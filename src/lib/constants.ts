export const FREELANCE_SERVICES = [
  "Website Development",
  "Website Redesign",
  "Landing Page Development",
  "Business Websites",
  "E-commerce Websites",
  "SEO",
  "Local SEO",
  "Google Business Profile Optimization",
  "Social Media Management",
  "Digital Marketing",
] as const;

export const TARGET_INDUSTRIES = [
  "Real Estate",
  "Manufacturing",
  "Hotels & PGs",
  "Salons & Beauty",
  "Restaurants & Cafes",
  "Healthcare & Clinics",
  "Education & Coaching",
  "Retail & E-commerce",
  "Fitness & Wellness",
  "Home Services",
  "Other Local Business",
] as const;

export const TARGET_COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "United Arab Emirates",
  "Canada",
  "Australia",
  "Singapore",
  "Germany",
] as const;

export const DEFAULT_APP_SETTINGS = {
  ai_provider: "gemini" as "gemini" | "anthropic",
  ai_model_gemini: "gemini-3.8-flash",
  ai_model_anthropic: "claude-3-5-sonnet-20241022",
  daily_send_limit: 20,
  max_followups_per_lead: 3,
  auto_send_enabled: false,
  daily_automation_enabled: false,
  daily_automation_time: "09:00",
  default_language: "en" as "en" | "hi",
  default_tone: "professional" as "professional" | "friendly" | "short_direct" | "international",
  automation_country: "India",
  automation_city: "Delhi",
  automation_industries: ["Real Estate", "Restaurants & Cafes"],
  automation_lead_limit: 10,
  automation_min_score: 40,
};

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "New",
  audited: "Audited",
  draft_ready: "Draft Ready",
  contacted: "Contacted",
  replied: "Replied",
  interested: "Interested",
  meeting_booked: "Meeting Booked",
  proposal_sent: "Proposal Sent",
  converted: "Converted",
  not_interested: "Not Interested",
  do_not_contact: "Do Not Contact",
};

