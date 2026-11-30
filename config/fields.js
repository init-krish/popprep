// One source of truth for what each field offers. The page loads it from /api/fields.js and the
// server uses the same lists, so options from one field can never leak into another.
const FIELDS = {
  Tech: {
    icon: '💻', label: 'Tech',
    brief: 'This is a technology interview. Ask about software, engineering, data, systems, tools and engineering teamwork.',
    rolePlaceholder: 'e.g. SDE Intern',
    roles: ['SDE Intern', 'Frontend Developer', 'Data Analyst', 'ML Engineer'],
    courses: ['B.Tech CS', 'B.Tech AI & ML', 'B.Tech ECE', 'B.Tech Robotics', 'M.Tech', 'BCA', 'MCA'],
    focus: ['Mixed', 'Technical', 'Behavioral', 'System Design'],
    cast: ['Friendly HR', 'Apathetic Startup Founder', 'Brutal Tech Lead'],
    companies: [
      { id: 'None', label: 'Any company', brief: '' },
      { id: 'Google/FAANG', label: 'Google / FAANG', brief: 'Focus on scale, extreme edge cases and first principles.' },
      { id: 'Startup', label: 'Startup', brief: 'Focus on scrappiness, ownership and moving fast.' },
      { id: 'Product Co', label: 'Product Co', brief: 'Focus on user empathy, product quality and metrics.' },
      { id: 'IT Services', label: 'IT Services', brief: 'Focus on programming fundamentals, client delivery and willingness to learn.' }
    ]
  },
  Business: {
    icon: '📈', label: 'Business',
    brief: 'This is a business and management interview. Ask about strategy, marketing, finance, operations, sales, cases and people. Never ask programming or system design questions.',
    rolePlaceholder: 'e.g. Management Trainee',
    roles: ['Management Trainee', 'Marketing Associate', 'Business Analyst', 'Finance Intern'],
    courses: ['BBA', 'MBA', 'B.Com', 'M.Com'],
    focus: ['Mixed', 'Case Study', 'Behavioral', 'Market Sizing'],
    cast: ['Friendly HR', 'Fortune 500 Exec', 'Ruthless VC'],
    companies: [
      { id: 'None', label: 'Any company', brief: '' },
      { id: 'Consulting', label: 'Consulting', brief: 'Focus on structured frameworks and client presentation.' },
      { id: 'FMCG', label: 'FMCG / Consumer', brief: 'Focus on brands, distribution, consumers and sales execution.' },
      { id: 'Banking', label: 'Bank / Finance', brief: 'Focus on financial reasoning, risk, markets and compliance.' },
      { id: 'Startup', label: 'Startup', brief: 'Focus on growth, unit economics and ownership.' }
    ]
  },
  Law: {
    icon: '⚖️', label: 'Law',
    brief: 'This is a legal interview. Ask only about law: legal reasoning, statutes, case law, drafting, research, procedure, professional ethics and client handling. Never ask about programming, software engineering, system design or product metrics. Technology may come up only as a legal issue.',
    rolePlaceholder: 'e.g. Legal Intern',
    roles: ['Legal Intern', 'Associate', 'Corporate Counsel', 'Litigation Trainee'],
    courses: ['LLB', 'BBA LLB', 'BA LLB', 'LLM'],
    focus: ['Mixed', 'Case Law Analysis', 'Behavioral', 'Moot Court Prep'],
    cast: ['Friendly HR', 'Senior Partner', 'Strict Judge'],
    companies: [
      { id: 'None', label: 'Any workplace', brief: '' },
      { id: 'Law Firm', label: 'Law Firm', brief: 'Focus on legal research, flawless drafting, client service and workload.' },
      { id: 'Corporate Legal', label: 'In-house Legal', brief: 'Focus on contracts, compliance, risk and advising business teams.' },
      { id: 'Litigation', label: 'Litigation Chambers', brief: 'Focus on court procedure, argument, evidence and precedent.' }
    ]
  }
};

if (typeof module !== 'undefined') module.exports = { FIELDS };
