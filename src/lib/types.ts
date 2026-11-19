export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  headline: string | null;
  location: string | null;
  created_at: string;
}

export interface UserSkill {
  id: string;
  user_id: string;
  kind: 'offer' | 'want';
  skill_name: string;
  category: string;
  proficiency: string;
  description: string | null;
  created_at: string;
}

export interface MatchSuggestion {
  id: string;
  matched_user_id: string;
  score: number;
  shared_skills: { theyTeach: string[]; youTeach: string[] } | null;
  status: 'pending' | 'connected' | 'dismissed';
}

export interface Conversation {
  id: string;
  user1_id: string;
  user2_id: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export interface Session {
  id: string;
  title: string;
  skill_name: string;
  host_id: string;
  guest_id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: 'scheduled' | 'completed' | 'cancelled';
  meeting_url: string | null;
  notes: string | null;
}

export interface Review {
  id: string;
  reviewer_id: string;
  reviewee_id: string;
  session_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface LearningGoal {
  id: string;
  skill_name: string;
  target_level: string;
  progress: number;
  status: 'active' | 'completed' | 'paused';
  created_at: string;
}

export interface Assessment {
  id: string;
  skill_name: string;
  questions: AssessmentQuestion[] | null;
  score: number;
  passed: boolean;
  created_at: string;
}

export interface AssessmentQuestion {
  question: string;
  options: string[];
  answer: number;
}

export interface Certificate {
  id: string;
  skill_name: string;
  score: number;
  verification_code: string;
  issued_at: string;
}

export interface ForumPost {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string | null };
}

export interface ForumReply {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string | null };
}

export interface RoadmapStep {
  title: string;
  description: string;
  duration: string;
}

export const CATEGORIES = [
  'Technology',
  'Design',
  'Languages',
  'Business',
  'Music',
  'Fitness',
  'Cooking',
  'Academics',
  'Crafts',
  'Other',
];

export const PROFICIENCY_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
