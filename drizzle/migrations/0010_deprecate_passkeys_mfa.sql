COMMENT ON TABLE public.admin_passkeys IS 'DEPRECATED: MFA/passkeys deferred (PRD v1.5); drop after publish';
COMMENT ON TABLE public.admin_webauthn_challenges IS 'DEPRECATED: MFA/passkeys deferred (PRD v1.5); drop after publish';
COMMENT ON TABLE public.admin_login_grants IS 'DEPRECATED: MFA/passkeys deferred (PRD v1.5); drop after publish';
ALTER TABLE public.admin_security_challenges DROP CONSTRAINT admin_security_challenges_action_check;
ALTER TABLE public.admin_security_challenges ADD CONSTRAINT admin_security_challenges_action_check
  CHECK (action = ANY (ARRAY['passkey_enroll','passkey_remove','credential_change','email_change','master_admin_role_change','permanent_deletion']));