ALTER TABLE public.network_settings ADD COLUMN mailerlite_webhook_secret text;
CREATE INDEX marketing_consent_events_market ON public.marketing_consent_events (market_id);
COMMENT ON COLUMN public.network_settings.mailerlite_webhook_secret IS 'Server-only MailerLite webhook HMAC secret; never include in client responses.';