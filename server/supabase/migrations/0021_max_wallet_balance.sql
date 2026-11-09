-- Run manually in the Supabase SQL editor, after 0020_password_reset_codes.sql.
--
-- Caps every wallet at a maximum balance (MAX_WALLET_BALANCE in common/constants/wallet.consts.ts,
-- passed in by the server like the other amounts). award_coins (game rewards, entry-fee shares and
-- refunds) now stops at that cap. A wallet already above it before this migration keeps its coins
-- but gains nothing more until it goes back under the cap.

drop function if exists public.award_coins(uuid[], bigint[], bigint);

create or replace function public.award_coins(
    p_user_ids uuid[],
    p_amounts bigint[],
    p_starting_balance bigint,
    p_max_balance bigint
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

    if p_max_balance is null or p_max_balance < p_starting_balance then
        raise exception 'The maximum balance must be at least the starting balance'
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
    -- greatest(): a wallet already above the cap is never lowered by a credit.
    set balance = greatest(wallet.balance, least(wallet.balance + award.amount, p_max_balance)), updated_at = now()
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

revoke execute on function public.award_coins(uuid[], bigint[], bigint, bigint) from public, anon, authenticated;
grant execute on function public.award_coins(uuid[], bigint[], bigint, bigint) to service_role;
