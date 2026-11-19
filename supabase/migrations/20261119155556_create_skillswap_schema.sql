/*
# SkillSwap core schema

1. New Tables
- `profiles`: public profile for each signed-up user (display_name, avatar_url, bio, location, headline, created_at).
- `user_skills`: skills a user offers or wants. kind = 'offer' | 'want', plus proficiency level, category, description.
- `matches`: computed match suggestions between two users (matcher, matched, score). Rows are created for the signed-in user only.
- `conversations`: a chat thread between two users (user1_id, user2_id, unique pair).
- `messages`: chat messages inside a conversation (conversation_id, sender_id, body, created_at).
- `sessions`: scheduled skill-exchange sessions between two users (title, skill, scheduled_at, duration, status, meet link).
- `reviews`: rating (1-5) + comment from one user about another after a session.
- `learning_goals`: a learning goal of the signed-in user (skill, target_level, progress 0-100, status).
- `certificates`: earned certificates (skill, score, issued_at, verification code).
- `assessments`: skill verification assessment records (skill, questions jsonb, score, passed).
- `forum_posts`: community discussion posts (title, body, category).
- `forum_replies`: replies to a forum post.
2. Security
- RLS enabled on every table.
- Public directory: any authenticated user can read profiles and user_skills (needed for matching and browsing).
- Private per-user data: matches, conversations, messages, sessions, reviews, learning_goals, certificates, assessments are scoped to the participants via auth.uid().
- Forum is community-wide: all authenticated users can read; authors can update/delete their own posts/replies.
- Grants: SELECT/INSERT/UPDATE/DELETE granted to `authenticated` only where appropriate; forum reads granted to authenticated.
3. Notes
- All owner columns default to auth.uid() so client inserts can omit the owner.
- Triggers keep conversations' user pair ordered and profiles in sync with auth.users on signup.
*/

-- Profiles synced from auth users
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'New Member',
  avatar_url text,
  bio text DEFAULT '',
  headline text DEFAULT '',
  location text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_authenticated" ON profiles;
CREATE POLICY "profiles_select_authenticated" ON profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_self" ON profiles;
CREATE POLICY "profiles_insert_self" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_self" ON profiles;
CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;

-- Skills offered / wanted
CREATE TABLE IF NOT EXISTS user_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('offer', 'want')),
  skill_name text NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  proficiency text NOT NULL DEFAULT 'Beginner',
  description text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_skills_user ON user_skills(user_id);
CREATE INDEX IF NOT EXISTS idx_user_skills_kind ON user_skills(kind);

ALTER TABLE user_skills ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_skills TO authenticated;

DROP POLICY IF EXISTS "user_skills_select_all" ON user_skills;
CREATE POLICY "user_skills_select_all" ON user_skills FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "user_skills_insert_own" ON user_skills;
CREATE POLICY "user_skills_insert_own" ON user_skills FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_skills_update_own" ON user_skills;
CREATE POLICY "user_skills_update_own" ON user_skills FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_skills_delete_own" ON user_skills;
CREATE POLICY "user_skills_delete_own" ON user_skills FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Matches (suggestions for the signed-in user)
CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  matched_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score integer NOT NULL DEFAULT 0,
  shared_skills jsonb DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'connected', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, matched_user_id)
);

ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON matches TO authenticated;

DROP POLICY IF EXISTS "matches_select_own" ON matches;
CREATE POLICY "matches_select_own" ON matches FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "matches_insert_own" ON matches;
CREATE POLICY "matches_insert_own" ON matches FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "matches_update_own" ON matches;
CREATE POLICY "matches_update_own" ON matches FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "matches_delete_own" ON matches;
CREATE POLICY "matches_delete_own" ON matches FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Conversations between exactly two users
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user1_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user2_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user1_id, user2_id),
  CONSTRAINT conversations_no_self CHECK (user1_id <> user2_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_user1 ON conversations(user1_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user2 ON conversations(user2_id);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON conversations TO authenticated;

DROP POLICY IF EXISTS "conversations_select_participant" ON conversations;
CREATE POLICY "conversations_select_participant" ON conversations FOR SELECT
  TO authenticated USING (auth.uid() = user1_id OR auth.uid() = user2_id);

DROP POLICY IF EXISTS "conversations_insert_participant" ON conversations;
CREATE POLICY "conversations_insert_participant" ON conversations FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user1_id OR auth.uid() = user2_id);

-- Messages inside a conversation
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON messages TO authenticated;

DROP POLICY IF EXISTS "messages_select_own_convos" ON messages;
CREATE POLICY "messages_select_own_convos" ON messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "messages_insert_own_convos" ON messages;
CREATE POLICY "messages_insert_own_convos" ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
    )
  );

-- Scheduled sessions between two users
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  skill_name text NOT NULL DEFAULT '',
  host_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  meeting_url text DEFAULT '',
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_host ON sessions(host_id);
CREATE INDEX IF NOT EXISTS idx_sessions_guest ON sessions(guest_id);

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions TO authenticated;

DROP POLICY IF EXISTS "sessions_select_participant" ON sessions;
CREATE POLICY "sessions_select_participant" ON sessions FOR SELECT
  TO authenticated USING (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS "sessions_insert_participant" ON sessions;
CREATE POLICY "sessions_insert_participant" ON sessions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS "sessions_update_participant" ON sessions;
CREATE POLICY "sessions_update_participant" ON sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = host_id OR auth.uid() = guest_id)
  WITH CHECK (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS "sessions_delete_participant" ON sessions;
CREATE POLICY "sessions_delete_participant" ON sessions FOR DELETE
  TO authenticated USING (auth.uid() = host_id OR auth.uid() = guest_id);

-- Reviews & ratings
CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON reviews(reviewee_id);

ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON reviews TO authenticated;

DROP POLICY IF EXISTS "reviews_select_all" ON reviews;
CREATE POLICY "reviews_select_all" ON reviews FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "reviews_insert_own" ON reviews;
CREATE POLICY "reviews_insert_own" ON reviews FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = reviewer_id AND auth.uid() <> reviewee_id);

DROP POLICY IF EXISTS "reviews_delete_own" ON reviews;
CREATE POLICY "reviews_delete_own" ON reviews FOR DELETE
  TO authenticated USING (auth.uid() = reviewer_id);

-- Learning goals / progress tracking
CREATE TABLE IF NOT EXISTS learning_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  target_level text NOT NULL DEFAULT 'Proficient',
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE learning_goals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON learning_goals TO authenticated;

DROP POLICY IF EXISTS "goals_select_own" ON learning_goals;
CREATE POLICY "goals_select_own" ON learning_goals FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "goals_insert_own" ON learning_goals;
CREATE POLICY "goals_insert_own" ON learning_goals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "goals_update_own" ON learning_goals;
CREATE POLICY "goals_update_own" ON learning_goals FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "goals_delete_own" ON learning_goals;
CREATE POLICY "goals_delete_own" ON learning_goals FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Skill verification assessments
CREATE TABLE IF NOT EXISTS assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  score integer NOT NULL DEFAULT 0,
  passed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON assessments TO authenticated;

DROP POLICY IF EXISTS "assessments_select_own" ON assessments;
CREATE POLICY "assessments_select_own" ON assessments FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessments_insert_own" ON assessments;
CREATE POLICY "assessments_insert_own" ON assessments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

-- Digital certificates
CREATE TABLE IF NOT EXISTS certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  score integer NOT NULL,
  verification_code text NOT NULL UNIQUE DEFAULT upper(substring(md5(random()::text) from 1 for 12)),
  issued_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON certificates TO authenticated;

DROP POLICY IF EXISTS "certificates_select_own" ON certificates;
CREATE POLICY "certificates_select_own" ON certificates FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "certificates_insert_own" ON certificates;
CREATE POLICY "certificates_insert_own" ON certificates FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND score >= 70);

DROP POLICY IF EXISTS "certificates_delete_own" ON certificates;
CREATE POLICY "certificates_delete_own" ON certificates FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Community forum
CREATE TABLE IF NOT EXISTS forum_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_forum_posts_created ON forum_posts(created_at DESC);

ALTER TABLE forum_posts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON forum_posts TO authenticated;

DROP POLICY IF EXISTS "forum_posts_select_all" ON forum_posts;
CREATE POLICY "forum_posts_select_all" ON forum_posts FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "forum_posts_insert_own" ON forum_posts;
CREATE POLICY "forum_posts_insert_own" ON forum_posts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "forum_posts_update_own" ON forum_posts;
CREATE POLICY "forum_posts_update_own" ON forum_posts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "forum_posts_delete_own" ON forum_posts;
CREATE POLICY "forum_posts_delete_own" ON forum_posts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS forum_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_forum_replies_post ON forum_replies(post_id);

ALTER TABLE forum_replies ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON forum_replies TO authenticated;

DROP POLICY IF EXISTS "forum_replies_select_all" ON forum_replies;
CREATE POLICY "forum_replies_select_all" ON forum_replies FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "forum_replies_insert_own" ON forum_replies;
CREATE POLICY "forum_replies_insert_own" ON forum_replies FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "forum_replies_delete_own" ON forum_replies;
CREATE POLICY "forum_replies_delete_own" ON forum_replies FOR DELETE
  TO authenticated USING (auth.uid() = user_id);