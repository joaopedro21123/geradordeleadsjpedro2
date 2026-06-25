
-- =========================================================
-- Enums
-- =========================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.profile_status AS ENUM ('pending', 'approved', 'rejected');

-- =========================================================
-- profiles
-- =========================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  status public.profile_status NOT NULL DEFAULT 'pending',
  daily_limit INT NOT NULL DEFAULT 50,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- user_roles + has_role()
-- =========================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- =========================================================
-- app_settings (chave/valor)
-- =========================================================
CREATE TABLE public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- segments (segmento -> CNAEs)
-- =========================================================
CREATE TABLE public.segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  cnae_codes TEXT[] NOT NULL DEFAULT '{}',
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.segments TO authenticated;
GRANT ALL ON public.segments TO service_role;
ALTER TABLE public.segments ENABLE ROW LEVEL SECURITY;

-- =========================================================
-- lead_generations (histórico/consumo)
-- =========================================================
CREATE TABLE public.lead_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  filters JSONB NOT NULL,
  qty_requested INT NOT NULL,
  qty_returned INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.lead_generations TO authenticated;
GRANT ALL ON public.lead_generations TO service_role;
ALTER TABLE public.lead_generations ENABLE ROW LEVEL SECURITY;
CREATE INDEX lead_generations_user_day_idx
  ON public.lead_generations (user_id, created_at);

-- =========================================================
-- RLS Policies
-- =========================================================

-- profiles
CREATE POLICY "profiles: read own" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY "profiles: update own basic" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles: admin read all" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "profiles: admin update all" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "profiles: insert self" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

-- user_roles
CREATE POLICY "roles: read own" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "roles: admin read all" ON public.user_roles
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "roles: admin manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- app_settings
CREATE POLICY "settings: read authenticated" ON public.app_settings
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "settings: admin manage" ON public.app_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- segments
CREATE POLICY "segments: read authenticated" ON public.segments
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "segments: admin manage" ON public.segments
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- lead_generations
CREATE POLICY "generations: read own" ON public.lead_generations
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "generations: insert own" ON public.lead_generations
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "generations: admin read all" ON public.lead_generations
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- =========================================================
-- updated_at trigger
-- =========================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_segments_updated BEFORE UPDATE ON public.segments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================================================
-- handle_new_user: cria profile + role 'user' ao signup
-- =========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  default_limit INT := 50;
  initial_status public.profile_status := 'pending';
  initial_role public.app_role := 'user';
BEGIN
  IF NEW.email = 'jotapedrof98@gmail.com' THEN
    initial_status := 'approved';
    initial_role := 'admin';
    default_limit := 100000;
  ELSE
    SELECT COALESCE((value->>'value')::int, 50) INTO default_limit
    FROM public.app_settings WHERE key = 'default_daily_limit';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, status, daily_limit)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
    NEW.raw_user_meta_data->>'avatar_url',
    initial_status,
    default_limit
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, initial_role)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Seed default segments
INSERT INTO public.segments (name, description, cnae_codes, sort_order) VALUES
('Restaurantes e Alimentação', 'Restaurantes, bares, lanchonetes e similares', ARRAY['5611201', '5611203', '5611204', '5611205', '5620104'], 10),
('Lojas de Vestuário e Calçados', 'Comércio varejista de roupas, calçados e acessórios', ARRAY['4781400', '4782201', '4782202'], 20),
('Clínicas Médicas', 'Serviços médicos ambulatoriais e de consultas', ARRAY['8630501', '8630502', '8630503'], 30),
('Salões de Beleza e Estética', 'Cabeleireiros, manicures e estética', ARRAY['9602501', '9602502'], 40),
('Supermercados e Mercearias', 'Mercados, mercearias, supermercados e hipermercados', ARRAY['4711301', '4711302', '4712100'], 50),
('Materiais de Construção', 'Ferragens, ferramentas e materiais de construção em geral', ARRAY['4744099', '4744001', '4744005'], 60)
ON CONFLICT (name) DO NOTHING;

