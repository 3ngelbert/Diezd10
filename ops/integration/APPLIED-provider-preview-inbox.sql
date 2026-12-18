-- Dedicated test-only inbox. No additional table grants or SECURITY DEFINER.
create or replace function api.d10_preview_stripe_receive(p_event_id text,p_event_type text,p_object_id text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9_]{1,200}$'
    or p_event_type is null or p_event_type not in ('checkout.session.completed','invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted')
    or p_object_id is null or p_object_id !~ '^[A-Za-z0-9_]{1,200}$' then
    raise exception 'invalid preview event' using errcode='22023';
  end if;
  insert into commerce.webhook_events(provider,external_event_id,event_type,livemode,signature_verified,status,payload,processed_at)
  values('stripe_preview',p_event_id,p_event_type,false,true,'processed',jsonb_build_object('objectId',p_object_id,'reconciliation','disabled'),now())
  on conflict(provider,external_event_id) do nothing;
  if found then return 'stored'; else return 'duplicate'; end if;
end $$;
revoke all on function api.d10_preview_stripe_receive(text,text,text) from public,anon,authenticated;
grant execute on function api.d10_preview_stripe_receive(text,text,text) to service_role;

create or replace function api.d10_preview_meta_receive(p_event_hash text,p_result_count integer)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  if p_event_hash is null or p_event_hash !~ '^[a-f0-9]{64}$'
    or p_result_count is null or p_result_count not between 0 and 3 then
    raise exception 'invalid preview event' using errcode='22023';
  end if;
  insert into commerce.webhook_events(provider,external_event_id,event_type,livemode,signature_verified,status,payload,processed_at)
  values('meta_preview',p_event_hash,'rag_preview',false,true,'processed',jsonb_build_object('resultCount',p_result_count,'delivery','disabled'),now())
  on conflict(provider,external_event_id) do nothing;
  if found then return 'stored'; else return 'duplicate'; end if;
end $$;
revoke all on function api.d10_preview_meta_receive(text,integer) from public,anon,authenticated;
grant execute on function api.d10_preview_meta_receive(text,integer) to service_role;
