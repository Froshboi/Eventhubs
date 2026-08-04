CREATE TABLE public.organizer_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  settlement_provider TEXT NOT NULL DEFAULT 'paystack',
  settlement_bank_name TEXT NOT NULL,
  settlement_account_name TEXT NOT NULL,
  settlement_account_number TEXT NOT NULL,
  provider_recipient_code TEXT,
  platform_fee_bps INTEGER NOT NULL DEFAULT 750 CHECK (platform_fee_bps >= 0 AND platform_fee_bps <= 5000),
  payout_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.organizer_profiles TO authenticated;
GRANT ALL ON public.organizer_profiles TO service_role;
ALTER TABLE public.organizer_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Organizers view own payout profile" ON public.organizer_profiles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Organizers create own payout profile" ON public.organizer_profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Organizers update own payout profile" ON public.organizer_profiles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE TRIGGER organizer_profiles_set_updated_at BEFORE UPDATE ON public.organizer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
