export enum ProviderKind {
  OpenAI = 'openai',
  Anthropic = 'anthropic',
  AzureOpenAI = 'azure-openai',
  AzureFoundryClaude = 'azure-foundry-claude',
  OpenAICompatible = 'openai-compatible',
}

export enum EffortLevel {
  Default = 'default',
  Low = 'low',
  Medium = 'medium',
  High = 'high',
}

export enum FactScope {
  Global = 'global',
  Region = 'region',
  Country = 'country',
}

export enum FactKey {
  FirstName = 'firstName',
  LastName = 'lastName',
  FullName = 'fullName',
  PreferredName = 'preferredName',
  Pronouns = 'pronouns',
  Email = 'email',
  Phone = 'phone',
  AddressLine = 'addressLine',
  AddressLine2 = 'addressLine2',
  City = 'city',
  State = 'state',
  PostalCode = 'postalCode',
  Country = 'country',
  CurrentLocation = 'currentLocation',
  LinkedInUrl = 'linkedinUrl',
  GitHubUrl = 'githubUrl',
  PortfolioUrl = 'portfolioUrl',
  WebsiteUrl = 'websiteUrl',
  CurrentCompany = 'currentCompany',
  CurrentTitle = 'currentTitle',
  TotalExperienceYears = 'totalExperienceYears',
  HighestEducation = 'highestEducation',
  University = 'university',
  GraduationYear = 'graduationYear',
  WorkAuthorization = 'workAuthorization',
  RequiresSponsorship = 'requiresSponsorship',
  WillingToRelocate = 'willingToRelocate',
  NoticePeriod = 'noticePeriod',
  EarliestStartDate = 'earliestStartDate',
  ExpectedCompensation = 'expectedCompensation',
  CurrentCompensation = 'currentCompensation',
  PreferredWorkMode = 'preferredWorkMode',
  Gender = 'gender',
  Ethnicity = 'ethnicity',
  VeteranStatus = 'veteranStatus',
  DisabilityStatus = 'disabilityStatus',
  Custom = 'custom',
}

export enum FactValueKind {
  Text = 'text',
  Money = 'money',
}

export enum CompPeriod {
  Annual = 'annual',
  Monthly = 'monthly',
  Hourly = 'hourly',
}

export enum CompBasis {
  Base = 'base',
  TotalComp = 'totalComp',
  CTC = 'ctc',
}

export enum NarrativeType {
  Experience = 'experience',
  Project = 'project',
  Achievement = 'achievement',
  Education = 'education',
  About = 'about',
}

export enum WorkMode {
  Onsite = 'onsite',
  Hybrid = 'hybrid',
  Remote = 'remote',
  Unknown = 'unknown',
}

export enum ApplicationStatus {
  Saved = 'saved',
  Applied = 'applied',
  Assessment = 'assessment',
  Interviewing = 'interviewing',
  Offer = 'offer',
  Rejected = 'rejected',
  Withdrawn = 'withdrawn',
  Ghosted = 'ghosted',
}

export enum AnswerSource {
  Manual = 'manual',
  AI = 'ai',
  AIEdited = 'aiEdited',
  Reused = 'reused',
  Fact = 'fact',
}

export enum QuestionType {
  WhyCompany = 'whyCompany',
  WhyRole = 'whyRole',
  AboutYou = 'aboutYou',
  Strengths = 'strengths',
  Weakness = 'weakness',
  Conflict = 'conflict',
  Project = 'project',
  Leadership = 'leadership',
  CoverLetter = 'coverLetter',
  Salary = 'salary',
  Availability = 'availability',
  Other = 'other',
}

export enum FieldKind {
  Text = 'text',
  TextArea = 'textarea',
  Email = 'email',
  Phone = 'tel',
  Url = 'url',
  Number = 'number',
  Date = 'date',
  Select = 'select',
  RadioGroup = 'radio',
  Checkbox = 'checkbox',
  File = 'file',
  Combobox = 'combobox',
  MultiSelect = 'multiselect',
}

export enum FieldMark {
  Filled = 'filled',
  Attention = 'attention',
}

export enum PlanItemKind {
  Fact = 'fact',
  KnownQuestion = 'knownQuestion',
  OpenQuestion = 'openQuestion',
  ChoiceQuestion = 'choiceQuestion',
  Resume = 'resume',
  Skill = 'skill',
}

export enum PlanItemState {
  Ready = 'ready',
  NeedsInput = 'needsInput',
  NeedsDraft = 'needsDraft',
}

export enum Tone {
  Professional = 'professional',
  Conversational = 'conversational',
  Concise = 'concise',
  Enthusiastic = 'enthusiastic',
}

export enum AnswerLength {
  Short = 'short',
  Medium = 'medium',
  Long = 'long',
}

export enum LanguageVariant {
  AutoFromJob = 'auto',
  EnglishUS = 'en-US',
  EnglishGB = 'en-GB',
}

export enum LogLevel {
  Debug = 'debug',
  Info = 'info',
  Warn = 'warn',
  Error = 'error',
}

export enum ChatRole {
  User = 'user',
  Assistant = 'assistant',
  Tool = 'tool',
}

export enum ToolEffect {
  Read = 'read',
  Write = 'write',
}

export enum ToolCallStatus {
  Done = 'done',
  PendingApproval = 'pendingApproval',
  Approved = 'approved',
  Rejected = 'rejected',
  Failed = 'failed',
}

export enum JobSource {
  Page = 'page',
  Carried = 'carried',
  Manual = 'manual',
}

export enum KeychainStatus {
  Ready = 'ready',
  HelperMissing = 'helperMissing',
  Error = 'error',
}

export enum SectionImportChoice {
  KeepMine = 'keepMine',
  Replace = 'replace',
  Add = 'add',
}

export enum ValueImportChoice {
  Saved = 'saved',
  Imported = 'imported',
}

export enum SkillLevel {
  Beginner = 'beginner',
  Intermediate = 'intermediate',
  Advanced = 'advanced',
  Expert = 'expert',
}

export enum SkillQuestionKind {
  List = 'list',
  Years = 'years',
  Has = 'has',
}

export enum ApplyRunStatus {
  Running = 'running',
  Paused = 'paused',
  ReadyForReview = 'readyForReview',
  Stopped = 'stopped',
  Failed = 'failed',
}

export enum ApplyPauseReason {
  SignIn = 'signIn',
  Captcha = 'captcha',
  NeedsInput = 'needsInput',
  NoNextButton = 'noNextButton',
  NoProgress = 'noProgress',
  NoForm = 'noForm',
  StepLimit = 'stepLimit',
  Interrupted = 'interrupted',
}

export enum ApplyActivity {
  Filling = 'filling',
  Drafting = 'drafting',
  MovingOn = 'movingOn',
}

export enum ApplyReviewKind {
  Drafted = 'drafted',
  Reused = 'reused',
}

export enum StepButtonKind {
  Submit = 'submit',
  Next = 'next',
  Other = 'other',
}
