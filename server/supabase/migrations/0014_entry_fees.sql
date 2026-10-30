-- Run manually in the Supabase SQL editor, after 0013_equipped_cosmetics.sql.
--
-- Entry fees of the games with an entry price. The server debits every player (organizer included)
-- before they reach the waiting room, refunds those who leave it before the start and shares the
-- whole pot at the end of the game; refunds and payouts reuse award_coins.

-- Raises INSUFFICIENT_FUNDS (the server maps it to WalletErrorCode) and then changes nothing.
-- Returns the balance left after the debit.
create or replace function public.spend_coins(
    p_user_id uuid,
    p_amount bigint,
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
    if p_amount is null or p_amount < 0 then
        raise exception 'Invalid amount'
            using errcode = '22023';
    end if;

    perform public.ensure_wallet(p_user_id, p_starting_balance);

    -- Locked so two debits at once cannot both spend the same coins.
    select wallet.balance into v_balance
    from public.user_wallets as wallet
    where wallet.user_id = p_user_id
    for update;

    if v_balance < p_amount then
        raise exception 'INSUFFICIENT_FUNDS';
    end if;

    update public.user_wallets as wallet
    set balance = wallet.balance - p_amount, updated_at = now()
    where wallet.user_id = p_user_id
    returning wallet.balance into v_balance;

    return v_balance;
end;
$$;

revoke execute on function public.spend_coins(uuid, bigint, bigint) from public, anon, authenticated;
grant execute on function public.spend_coins(uuid, bigint, bigint) to service_role;
