-- Run manually in the Supabase SQL editor, after 0010_record_completed_game_skip_deleted_accounts.sql.
--
-- Virtual currency and boutique purchases, kept on the account so every client sees the same balance
-- and items. The amounts (starting balance, item prices, game rewards) are owned by the server
-- (server/app/constants/wallet.consts.ts and common/constants/boutique.const.ts) and passed in: only
-- the service role may call these functions, and clients can only read their own rows.
--
-- A wallet is created on first use with the starting balance, so accounts that existed before this
-- migration get one too.

create table public.user_wallets (
    user_id uuid primary key references public.profiles (id) on delete cascade,
    balance bigint not null check (balance >= 0),
    updated_at timestamptz not null default now()
);

create table public.user_owned_items (
    user_id uuid not null references public.profiles (id) on delete cascade,
    item_id text not null,
    price_paid bigint not null check (price_paid >= 0),
    purchased_at timestamptz not null default now(),
    primary key (user_id, item_id)
);

alter table public.user_wallets enable row level security;
alter table public.user_owned_items enable row level security;

create policy "Users can read their own wallet"
    on public.user_wallets for select
    to authenticated
    using ((select auth.uid()) = user_id);

create policy "Users can read their own items"
    on public.user_owned_items for select
    to authenticated
    using ((select auth.uid()) = user_id);

revoke all on table public.user_wallets, public.user_owned_items from anon, authenticated;
grant select on table public.user_wallets, public.user_owned_items to authenticated;

create or replace function public.ensure_wallet(p_user_id uuid, p_starting_balance bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_balance bigint;
begin
    if p_starting_balance is null or p_starting_balance <= 0 then
        raise exception 'The starting balance must be positive'
            using errcode = '22023';
    end if;

    insert into public.user_wallets (user_id, balance)
    values (p_user_id, p_starting_balance)
    on conflict (user_id) do nothing;

    select wallet.balance into v_balance
    from public.user_wallets as wallet
    where wallet.user_id = p_user_id;

    return v_balance;
end;
$$;

-- Raises INSUFFICIENT_FUNDS or ITEM_ALREADY_OWNED (the server maps them to WalletErrorCode) and
-- then changes nothing. Returns the balance left after the purchase.
create or replace function public.purchase_item(
    p_user_id uuid,
    p_item_id text,
    p_price bigint,
    p_starting_balance bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_balance bigint;
begin
    if p_item_id is null or p_price is null or p_price < 0 then
        raise exception 'Invalid item or price'
            using errcode = '22023';
    end if;

    perform public.ensure_wallet(p_user_id, p_starting_balance);

    -- Locked so two purchases at once cannot both spend the same coins.
    select wallet.balance into v_balance
    from public.user_wallets as wallet
    where wallet.user_id = p_user_id
    for update;

    if exists (
        select 1 from public.user_owned_items as owned
        where owned.user_id = p_user_id and owned.item_id = p_item_id
    ) then
        raise exception 'ITEM_ALREADY_OWNED';
    end if;

    if v_balance < p_price then
        raise exception 'INSUFFICIENT_FUNDS';
    end if;

    update public.user_wallets as wallet
    set balance = wallet.balance - p_price, updated_at = now()
    where wallet.user_id = p_user_id
    returning wallet.balance into v_balance;

    insert into public.user_owned_items (user_id, item_id, price_paid)
    values (p_user_id, p_item_id, p_price);

    return v_balance;
end;
$$;

-- Credits every account in [p_user_ids] with the amount at the same index, in one transaction, and
-- returns the new balances. Like record_completed_game, accounts deleted before the game ended are
-- skipped instead of failing the whole call.
create or replace function public.award_coins(
    p_user_ids uuid[],
    p_amounts bigint[],
    p_starting_balance bigint
)
returns setof public.user_wallets
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_starting_balance is null or p_starting_balance <= 0 then
        raise exception 'The starting balance must be positive'
            using errcode = '22023';
    end if;

    if coalesce(cardinality(p_user_ids), 0) <> coalesce(cardinality(p_amounts), 0) then
        raise exception 'Every account needs exactly one amount'
            using errcode = '22023';
    end if;

    if array_position(p_user_ids, null) is not null
        or exists (select 1 from unnest(coalesce(p_amounts, '{}'::bigint[])) as amount where amount is null or amount < 0) then
        raise exception 'Account IDs and amounts cannot be null, and amounts cannot be negative'
            using errcode = '22023';
    end if;

    -- Locked so an account deleted at this very moment waits for these writes to finish.
    perform 1
    from public.profiles as profile
    where profile.id = any(coalesce(p_user_ids, '{}'::uuid[])) and not profile.is_deleted
    for key share;

    insert into public.user_wallets (user_id, balance)
    select profile.id, p_starting_balance
    from public.profiles as profile
    where profile.id = any(coalesce(p_user_ids, '{}'::uuid[])) and not profile.is_deleted
    on conflict (user_id) do nothing;

    return query
    update public.user_wallets as wallet
    set balance = wallet.balance + award.amount, updated_at = now()
    from (
        select credit.user_id, sum(credit.amount)::bigint as amount
        from unnest(p_user_ids, p_amounts) as credit(user_id, amount)
        group by credit.user_id
    ) as award
    join public.profiles as profile on profile.id = award.user_id and not profile.is_deleted
    where wallet.user_id = award.user_id
    returning wallet.*;
end;
$$;

revoke execute on function public.ensure_wallet(uuid, bigint) from public, anon, authenticated;
revoke execute on function public.purchase_item(uuid, text, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.award_coins(uuid[], bigint[], bigint) from public, anon, authenticated;
grant execute on function public.ensure_wallet(uuid, bigint) to service_role;
grant execute on function public.purchase_item(uuid, text, bigint, bigint) to service_role;
grant execute on function public.award_coins(uuid[], bigint[], bigint) to service_role;
