import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Compass, LayoutDashboard, Map, BookOpen, Code2, Trophy, Bot, CalendarCheck,
  Sparkles, ArrowRight, CheckCircle2, Circle, Flame, Target, Award, FolderGit2,
  Clock, Search, Filter, Bookmark, BookmarkCheck, ExternalLink, Send, RefreshCw,
  Plus, ChevronRight, ChevronLeft, ShieldCheck, AlertCircle, User, LogOut, LogIn,
  Menu, X, Play, Check, Zap, Layers, GraduationCap, Brain, Terminal, Cpu,
  Sliders, MessageSquare, HelpCircle, Star, Briefcase, ExternalLink as LinkIcon,
  Info, AlertTriangle, CheckSquare, Square, Trash2, Edit3, Eye
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, BarChart, Bar, Cell
} from 'recharts';
import { initializeApp } from 'firebase/app';
import {
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithPopup
} from 'firebase/auth';
import {
  getFirestore, doc, setDoc, getDoc, collection, onSnapshot, updateDoc, deleteDoc
} from 'firebase/firestore';

// ============================================================================
// 1. FIREBASE & GEMINI API CONFIGURATION
// ============================================================================

const appId = typeof (window as any).__app_id !== 'undefined' ? (window as any).__app_id : 'careeros-app-v1';
let auth: any = null;
let db: any = null;

try {
  if (typeof (window as any).__firebase_config !== 'undefined' && (window as any).__firebase_config) {
    const firebaseConfig = JSON.parse((window as any).__firebase_config);
    const firebaseApp = initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
  }
} catch (err) {
  console.warn('Firebase initialization skipped or running in standalone demo mode:', err);
}

// Gemini API Helper with Exponential Backoff
async function callGeminiAPI(
  prompt: string,
  systemInstruction: string = '',
  responseSchema: any = null
): Promise<any> {
  const apiKey = ''; // Runtime injected
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  const payload: any = {
    contents: [{ parts: [{ text: prompt }] }],
  };

  if (systemInstruction) {
    payload.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  if (responseSchema) {
    payload.generationConfig = {
      responseMimeType: 'application/json',
      responseSchema: responseSchema,
    };
  }

  const delays = [1000, 2000, 4000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error ${response.status}`);
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty response from Gemini');

      if (responseSchema) {
        return JSON.parse(text);
      }
      return text;
    } catch (error) {
      if (attempt === delays.length) {
        throw error;
      }
      await new Promise((res) => setTimeout(res, delays[attempt]));
    }
  }
}

// ============================================================================
// 2. TYPES & INTERFACES
// ============================================================================

type PageRoute =
  | 'landing'
  | 'onboarding'
  | 'discovery'
  | 'dashboard'
  | 'roadmap'
  | 'learn'
  | 'projects'
  | 'opportunities'
  | 'agent'
  | 'weekly';

interface StudentProfile {
  name: string;
  educationLevel: 'Class 10' | 'Intermediate' | 'Diploma' | 'Undergraduate' | 'Postgraduate';
  stream: string;
  favoriteSubjects: string[];
  interests: string[];
  strengths: string[];
  currentSkills: { name: string; level: number }[];
  careerAmbition: string;
  learningStyle: string;
  studyHoursPerDay: number;
  streakDays: number;
  isDemo?: boolean;
}

interface CareerRecommendation {
  id: string;
  title: string;
  matchScore: number;
  whyItFits: string;
  requiredEducation: string;
  essentialSkills: string[];
  difficulty: 'Beginner-Friendly' | 'Moderate' | 'Challenging' | 'Rigorous';
  alternativePaths: string[];
  recommendedStream: string;
}

interface RoadmapMilestone {
  id: string;
  stageNumber: number;
  title: string;
  objectives: string[];
  requiredSkills: string[];
  resources: { title: string; url: string }[];
  estimatedDuration: string;
  practicalAssignment: string;
  completed: boolean;
  progressNotes: string;
  isCustom?: boolean;
}

interface ProjectBlueprint {
  id: string;
  title: string;
  description: string;
  problemStatement: string;
  technologies: string[];
  features: string[];
  steps: { id: string; text: string; done: boolean }[];
  estimatedTime: string;
  expectedOutcome: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  githubChecklist: string[];
  portfolioTips: string;
  saved: boolean;
}

interface OpportunityItem {
  id: string;
  name: string;
  organization: string;
  category: 'Hackathon' | 'Buildathon' | 'Ideathon' | 'Coding Competition' | 'Internship' | 'Scholarship' | 'Fellowship' | 'Workshop';
  description: string;
  eligibility: string;
  deadline: string;
  skillsRequired: string[];
  mode: 'Online' | 'Offline' | 'Hybrid';
  cost: 'Free' | 'Paid';
  officialLink: string;
  isVerifiedProgram: boolean;
  isSampleDemo: boolean;
}

interface WeeklyPlan {
  weekLabel: string;
  summary: string;
  priorityActions: { id: string; title: string; reason: string; completed: boolean }[];
  dailyTargets: { day: string; focus: string; duration: string; completed: boolean }[];
  projectTask: { title: string; deliverable: string; completed: boolean };
  recommendedResources: { title: string; url: string; type: string }[];
  upcomingDeadlines: { title: string; date: string }[];
  achievementGoal: string;
}

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  timestamp: string;
  pendingGoalChange?: {
    newGoal: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected';
  };
}

// ============================================================================
// 3. PRELOADED DEMO DATA FOR RAHUL (CLASS 10 -> AI ENGINEER)
// ============================================================================

const DEMO_PROFILE_RAHUL: StudentProfile = {
  name: 'Rahul',
  educationLevel: 'Class 10',
  stream: 'Science & Mathematics (MPC Foundation)',
  favoriteSubjects: ['Mathematics', 'Computer Applications', 'Physics'],
  interests: ['Mathematics', 'Computers', 'Problem-Solving', 'Artificial Intelligence', 'Logic Puzzles'],
  strengths: ['Analytical Thinking', 'Pattern Recognition', 'Curiosity', 'Consistency'],
  currentSkills: [
    { name: 'Logical Reasoning', level: 72 },
    { name: 'Mathematics Basics', level: 68 },
    { name: 'Python Programming', level: 35 },
    { name: 'Problem Solving', level: 65 },
    { name: 'Data & Statistics', level: 25 },
    { name: 'AI & ML Concepts', level: 20 },
  ],
  careerAmbition: 'AI Engineer',
  learningStyle: 'Hands-on Projects & Visual Explanations',
  studyHoursPerDay: 2,
  streakDays: 9,
  isDemo: true,
};

const DEMO_CAREER_RECOMMENDATIONS: CareerRecommendation[] = [
  {
    id: 'rec-1',
    title: 'AI Engineer',
    matchScore: 96,
    whyItFits: 'Your strong foundation in Class 10 Mathematics combined with passion for computers and structured problem-solving aligns directly with building intelligent machine learning and generative AI systems.',
    requiredEducation: 'Class 11–12 (MPC: Maths, Physics, Chemistry) → B.Tech/B.E. in CS/AI & Data Science',
    essentialSkills: ['Python', 'Linear Algebra & Calculus', 'Probability & Statistics', 'PyTorch / TensorFlow', 'LLMs & Prompt Engineering'],
    difficulty: 'Challenging',
    alternativePaths: ['Machine Learning Researcher', 'AI Product Engineer', 'NLP Specialist'],
    recommendedStream: 'Science with Mathematics & Computer Science (MPC)',
  },
  {
    id: 'rec-2',
    title: 'Data Scientist',
    matchScore: 91,
    whyItFits: 'Combines your love for mathematics and analytical pattern recognition to uncover insights and build predictive models from real-world datasets.',
    requiredEducation: 'Class 11–12 (Maths/Statistics) → B.Sc./B.Tech in Data Science, Statistics, or Computer Science',
    essentialSkills: ['Python / R', 'SQL', 'Statistical Modeling', 'Data Visualization', 'Pandas & Scikit-Learn'],
    difficulty: 'Moderate',
    alternativePaths: ['Quantitative Analyst', 'Business Intelligence Engineer'],
    recommendedStream: 'Science (MPC) or Commerce with Applied Mathematics',
  },
  {
    id: 'rec-3',
    title: 'Full-Stack Software Engineer',
    matchScore: 87,
    whyItFits: 'Ideal for turning logical ideas into real web and mobile applications quickly while building a strong engineering foundation.',
    requiredEducation: 'Class 11–12 (Any stream with Maths/CS preferred) → B.Tech/BCA in Computer Science',
    essentialSkills: ['JavaScript / TypeScript', 'React', 'Node.js', 'Databases (SQL/NoSQL)', 'Git & System Design'],
    difficulty: 'Moderate',
    alternativePaths: ['Frontend Architect', 'Cloud & DevOps Engineer'],
    recommendedStream: 'Science (MPC) or Computer Applications',
  },
  {
    id: 'rec-4',
    title: 'Robotics & Autonomous Systems Engineer',
    matchScore: 83,
    whyItFits: 'Bridges mathematics, physics, and computer programming to create smart physical machines and computer vision systems.',
    requiredEducation: 'Class 11–12 (MPC) → B.Tech in Robotics, Mechatronics, or Electronics & CS',
    essentialSkills: ['C++ & Python', 'Computer Vision', 'Control Systems', 'Embedded Hardware', 'Linear Algebra'],
    difficulty: 'Rigorous',
    alternativePaths: ['Computer Vision Engineer', 'Embedded AI Developer'],
    recommendedStream: 'Science with Physics & Mathematics (MPC)',
  },
  {
    id: 'rec-5',
    title: 'Cybersecurity & AI Safety Analyst',
    matchScore: 79,
    whyItFits: 'Uses logical puzzles and adversarial problem-solving to protect digital infrastructure and ensure AI systems remain safe and reliable.',
    requiredEducation: 'Class 11–12 (MPC/CS) → B.Tech in Cybersecurity or Computer Science',
    essentialSkills: ['Networking Fundamentals', 'Linux & Python', 'Cryptography', 'Threat Analysis', 'AI Red-Teaming'],
    difficulty: 'Moderate',
    alternativePaths: ['Ethical Hacker', 'Security Architect'],
    recommendedStream: 'Science (MPC) with Computer Science',
  },
];

const DEMO_ROADMAP_AI_ENGINEER: RoadmapMilestone[] = [
  {
    id: 'ms-1',
    stageNumber: 1,
    title: 'Academic Foundation (Class 11–12 MPC + CS)',
    objectives: [
      'Choose Science with Mathematics, Physics, and Computer Science after Class 10',
      'Master Class 11–12 Algebra, Trigonometry, Coordinate Geometry, and Calculus basics',
      'Build disciplined 2-hour daily self-study habits alongside school curriculum',
    ],
    requiredSkills: ['Algebra & Functions', 'Analytical Geometry', 'Computational Thinking'],
    resources: [
      { title: 'Khan Academy: Precalculus & Calculus', url: 'https://www.khanacademy.org/math' },
      { title: 'NCERT Mathematics Class 11 & 12', url: 'https://ncert.nic.in/textbook.php' },
    ],
    estimatedDuration: 'Ongoing (High School Track)',
    practicalAssignment: 'Create a visual formula & concept notebook connecting Class 10–11 algebra graphs to how computers plot data.',
    completed: true,
    progressNotes: 'Completed Class 10 with 94% in Maths; opted for MPC + Computer Science stream.',
  },
  {
    id: 'ms-2',
    stageNumber: 2,
    title: 'Programming Fundamentals with Python',
    objectives: [
      'Understand variables, loops, conditionals, functions, and error handling',
      'Master Python lists, dictionaries, sets, and file I/O',
      'Write clean, modular code without relying on copy-paste',
    ],
    requiredSkills: ['Python 3', 'Problem Decomposition', 'Debugging'],
    resources: [
      { title: 'Official Python Tutorial', url: 'https://docs.python.org/3/tutorial/' },
      { title: 'Harvard CS50P (Intro to Python)', url: 'https://cs50.harvard.edu/python/' },
    ],
    estimatedDuration: '6 Weeks (at 2 hrs/day)',
    practicalAssignment: 'Build a CLI Smart Study Timer & Quiz Tracker in pure Python that saves scores to a JSON/CSV file.',
    completed: true,
    progressNotes: 'Finished loops, functions, and dictionaries; built a CLI calculator and number guessing AI.',
  },
  {
    id: 'ms-3',
    stageNumber: 3,
    title: 'Mathematics & Statistics for AI',
    objectives: [
      'Understand vectors, matrices, dot products, and transformations intuitively',
      'Learn probability distributions, Bayes theorem, mean, variance, and correlation',
      'Grasp derivatives and gradients as the engine behind machine learning optimization',
    ],
    requiredSkills: ['Linear Algebra Intuition', 'Probability & Statistics', 'Basic Differential Calculus'],
    resources: [
      { title: '3Blue1Brown: Essence of Linear Algebra', url: 'https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab' },
      { title: 'Khan Academy: Statistics & Probability', url: 'https://www.khanacademy.org/math/statistics-probability' },
    ],
    estimatedDuration: '8 Weeks',
    practicalAssignment: 'Implement matrix multiplication and linear regression from scratch in Python using only lists and math.',
    completed: false,
    progressNotes: 'Currently watching 3Blue1Brown series and practicing probability problems.',
  },
  {
    id: 'ms-4',
    stageNumber: 4,
    title: 'Data Structures, Algorithms & Scientific Python',
    objectives: [
      'Analyze time & space complexity (Big-O notation)',
      'Master arrays, hash maps, trees, graphs, and recursion',
      'Use NumPy for vectorized math and Pandas for tabular data manipulation',
    ],
    requiredSkills: ['DSA Fundamentals', 'NumPy', 'Pandas', 'Matplotlib'],
    resources: [
      { title: 'NumPy Quickstart Documentation', url: 'https://numpy.org/doc/stable/user/quickstart.html' },
      { title: 'NeetCode Roadmap (Foundations)', url: 'https://neetcode.io/roadmap' },
    ],
    estimatedDuration: '8 Weeks',
    practicalAssignment: 'Analyze a public IPL Cricket or Student Performance dataset using Pandas and visualize 5 insights.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-5',
    stageNumber: 5,
    title: 'Classical Machine Learning',
    objectives: [
      'Understand supervised vs unsupervised learning, train/validation/test splits, and overfitting',
      'Implement Regression, Decision Trees, Random Forests, SVMs, and K-Means Clustering',
      'Evaluate models using accuracy, precision, recall, F1-score, and RMSE',
    ],
    requiredSkills: ['Scikit-Learn', 'Feature Engineering', 'Model Evaluation'],
    resources: [
      { title: 'Google Machine Learning Crash Course', url: 'https://developers.google.com/machine-learning/crash-course' },
      { title: 'Scikit-Learn User Guide', url: 'https://scikit-learn.org/stable/user_guide.html' },
    ],
    estimatedDuration: '8 Weeks',
    practicalAssignment: 'Train a House Price or Exam Score Predictor with feature importance analysis.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-6',
    stageNumber: 6,
    title: 'Deep Learning & Neural Networks',
    objectives: [
      'Understand perceptrons, activation functions, backpropagation, and gradient descent',
      'Build Convolutional Neural Networks (CNNs) for vision and sequence models',
      'Train models in PyTorch using Google Colab GPUs',
    ],
    requiredSkills: ['PyTorch', 'Neural Network Architecture', 'Computer Vision Basics'],
    resources: [
      { title: 'fast.ai Practical Deep Learning', url: 'https://course.fast.ai/' },
      { title: 'PyTorch 60-Minute Blitz', url: 'https://pytorch.org/tutorials/beginner/deep_learning_60min_blitz.html' },
    ],
    estimatedDuration: '8 Weeks',
    practicalAssignment: 'Build a Plant Leaf Disease or Handwritten Digit classifier web demo.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-7',
    stageNumber: 7,
    title: 'Generative AI, Transformers & LLMs',
    objectives: [
      'Understand tokenization, embeddings, self-attention, and Transformer architecture',
      'Build Retrieval-Augmented Generation (RAG) apps using vector embeddings',
      'Design structured prompts, function calling, and evaluation guardrails',
    ],
    requiredSkills: ['Gemini API', 'Embeddings & RAG', 'Prompt Engineering', 'AI Agents'],
    resources: [
      { title: 'Andrej Karpathy: Intro to LLMs', url: 'https://www.youtube.com/watch?v=zjkBMFhNj_g' },
      { title: 'Google AI for Developers Docs', url: 'https://ai.google.dev/docs' },
    ],
    estimatedDuration: '6 Weeks',
    practicalAssignment: 'Build an NCERT Science Doubt-Solver that answers questions strictly citing textbook chapters.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-8',
    stageNumber: 8,
    title: 'End-to-End Practical AI Projects',
    objectives: [
      'Wrap ML/AI models into interactive web interfaces',
      'Handle latency, edge cases, and user feedback loops',
      'Complete 3 full-stack AI capstone projects solving real student/community problems',
    ],
    requiredSkills: ['Full-Stack Integration', 'API Design', 'Problem Framing'],
    resources: [
      { title: 'Hugging Face Spaces Hosting', url: 'https://huggingface.co/spaces' },
    ],
    estimatedDuration: '8 Weeks',
    practicalAssignment: 'Deploy a live AI study assistant or local language translator accessible on mobile.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-9',
    stageNumber: 9,
    title: 'GitHub Portfolio & Open-Source Presence',
    objectives: [
      'Learn Git branching, pull requests, and clean commit hygiene',
      'Write compelling READMEs with architecture diagrams, benchmarks, and live demo links',
      'Participate in teen/student hackathons and publish technical writeups',
    ],
    requiredSkills: ['Git & GitHub', 'Technical Writing', 'Project Documentation'],
    resources: [
      { title: 'GitHub Skills Interactive Courses', url: 'https://skills.github.com/' },
    ],
    estimatedDuration: '4 Weeks',
    practicalAssignment: 'Publish 3 documented repositories on GitHub with pinned profile README.',
    completed: false,
    progressNotes: '',
  },
  {
    id: 'ms-10',
    stageNumber: 10,
    title: 'Competitions, Research Programs & Early Internships',
    objectives: [
      'Compete in Kaggle beginner competitions and national student hackathons',
      'Apply for high-school/early-undergrad AI research programs and summer internships',
      'Prepare technical resume, project walkthroughs, and coding interview fundamentals',
    ],
    requiredSkills: ['Technical Communication', 'System Intuition', 'Interview Readiness'],
    resources: [
      { title: 'Kaggle Learn & Competitions', url: 'https://www.kaggle.com/learn' },
    ],
    estimatedDuration: 'Ongoing',
    practicalAssignment: 'Submit a complete solution to a student hackathon or Kaggle tabular competition.',
    completed: false,
    progressNotes: '',
  },
];

const LEARNING_RESOURCES = [
  {
    id: 'res-1',
    title: 'CS50’s Introduction to Programming with Python',
    provider: 'Harvard University (edX / YouTube)',
    category: 'Programming',
    level: 'Beginner',
    duration: '15 Hours',
    cost: 'Free',
    description: 'Comprehensive beginner-friendly Python course taught by David J. Malan with hands-on problem sets.',
    url: 'https://cs50.harvard.edu/python/',
    recommendedForGoal: true,
  },
  {
    id: 'res-2',
    title: 'Essence of Linear Algebra & Neural Networks',
    provider: '3Blue1Brown (YouTube)',
    category: 'Mathematics',
    level: 'Beginner',
    duration: '6 Hours',
    cost: 'Free',
    description: 'Visual, geometric intuition behind vectors, matrices, eigenvalues, and how neural networks learn.',
    url: 'https://www.youtube.com/c/3blue1brown',
    recommendedForGoal: true,
  },
  {
    id: 'res-3',
    title: 'Google Machine Learning Crash Course',
    provider: 'Google Developers',
    category: 'AI & Machine Learning',
    level: 'Intermediate',
    duration: '15 Hours',
    cost: 'Free',
    description: 'Interactive lessons, NumPy/Pandas exercises, and real-world ML engineering best practices.',
    url: 'https://developers.google.com/machine-learning/crash-course',
    recommendedForGoal: true,
  },
  {
    id: 'res-4',
    title: 'Official Python 3 Documentation & Tutorial',
    provider: 'Python Software Foundation',
    category: 'Documentation',
    level: 'Beginner',
    duration: 'Self-paced',
    cost: 'Free',
    description: 'Authoritative language reference and standard library guide every Python developer relies on.',
    url: 'https://docs.python.org/3/tutorial/',
    recommendedForGoal: true,
  },
  {
    id: 'res-5',
    title: 'Practical Deep Learning for Coders',
    provider: 'fast.ai',
    category: 'AI & Machine Learning',
    level: 'Intermediate',
    duration: '20 Hours',
    cost: 'Free',
    description: 'Top-down, code-first deep learning course teaching PyTorch, computer vision, and NLP.',
    url: 'https://course.fast.ai/',
    recommendedForGoal: true,
  },
  {
    id: 'res-6',
    title: 'Khan Academy: Statistics & Probability',
    provider: 'Khan Academy',
    category: 'Mathematics',
    level: 'Beginner',
    duration: '12 Hours',
    cost: 'Free',
    description: 'Interactive practice problems covering distributions, probability rules, and statistical inference.',
    url: 'https://www.khanacademy.org/math/statistics-probability',
    recommendedForGoal: true,
  },
  {
    id: 'res-7',
    title: 'Intro to Large Language Models',
    provider: 'Andrej Karpathy (YouTube)',
    category: 'Generative AI',
    level: 'Beginner',
    duration: '1 Hour',
    cost: 'Free',
    description: 'Clear 1-hour masterclass explaining how modern LLMs work, train, and reason.',
    url: 'https://www.youtube.com/watch?v=zjkBMFhNj_g',
    recommendedForGoal: true,
  },
  {
    id: 'res-8',
    title: 'PyTorch Official Tutorials',
    provider: 'PyTorch Foundation',
    category: 'Documentation',
    level: 'Advanced',
    duration: 'Self-paced',
    cost: 'Free',
    description: 'Official tensor, autograd, neural network, and deployment tutorials.',
    url: 'https://pytorch.org/tutorials/',
    recommendedForGoal: false,
  },
];

const INITIAL_PROJECTS: ProjectBlueprint[] = [
  {
    id: 'proj-demo-1',
    title: 'AI Study Habit & Math Quiz Coach (CLI + Web)',
    description: 'An adaptive Python quiz engine that tracks mistakes in algebra and logic, adjusts question difficulty, and explains step-by-step solutions.',
    problemStatement: 'Students practicing math and logic often repeat the same conceptual mistakes without targeted feedback on weak sub-topics.',
    technologies: ['Python', 'JSON/CSV', 'Matplotlib', 'Gemini API'],
    features: [
      'Dynamic difficulty scaling based on recent accuracy streak',
      'Topic-wise weakness breakdown chart',
      'AI step-by-step hint generator without spoiling the final answer immediately',
    ],
    steps: [
      { id: 's1', text: 'Design question bank schema with topic tags and difficulty levels (1-5)', done: true },
      { id: 's2', text: 'Build adaptive scoring algorithm in Python', done: true },
      { id: 's3', text: 'Add Matplotlib weekly accuracy progress chart', done: false },
      { id: 's4', text: 'Integrate Gemini API for personalized mistake explanations', done: false },
    ],
    estimatedTime: '2 Weeks (2 hrs/day)',
    expectedOutcome: 'A working GitHub repository demonstrating Python fundamentals, data visualization, and basic AI integration.',
    difficulty: 'Beginner',
    githubChecklist: [
      'Include clear README.md with setup instructions & sample output screenshot',
      'Add requirements.txt and clean modular functions',
      'Never commit API keys — use .env.example',
    ],
    portfolioTips: 'Highlight how the adaptive difficulty algorithm improves retention compared to static quizzes.',
    saved: true,
  },
];

const OPPORTUNITIES_DATA: OpportunityItem[] = [
  {
    id: 'opp-1',
    name: 'Smart India Hackathon (SIH) — Junior & Senior Tracks',
    organization: 'Ministry of Education Innovation Cell, Govt. of India',
    category: 'Hackathon',
    description: 'Nationwide initiative providing students a platform to solve pressing real-world problems in AI, healthcare, agriculture, and smart education.',
    eligibility: 'School Students (Class 6–12 for Junior Track) & Higher Education Students',
    deadline: 'Annual Cycle (Check Official Portal)',
    skillsRequired: ['Problem Solving', 'Python / Web Dev', 'Prototyping', 'Teamwork'],
    mode: 'Hybrid',
    cost: 'Free',
    officialLink: 'https://www.sih.gov.in/',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-2',
    name: 'Kaggle Getting Started & Playground Competitions',
    organization: 'Kaggle (Google)',
    category: 'Coding Competition',
    description: 'Hands-on machine learning challenges like Titanic Survival and House Prices designed specifically for beginners learning data science.',
    eligibility: 'Open to all students worldwide (13+)',
    deadline: 'Rolling / Monthly',
    skillsRequired: ['Python', 'Pandas', 'Scikit-Learn', 'Data Analysis'],
    mode: 'Online',
    cost: 'Free',
    officialLink: 'https://www.kaggle.com/competitions',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-3',
    name: 'NASA International Space Apps Challenge',
    organization: 'NASA & Global Space Agency Partners',
    category: 'Hackathon',
    description: 'Global 48-hour hackathon where coders, scientists, designers, and storytellers use open NASA data to solve Earth and space challenges.',
    eligibility: 'Open to all ages (Youth & Students encouraged)',
    deadline: 'Annual October Event (Registration opens Summer)',
    skillsRequired: ['Python', 'Data Visualization', 'Creativity', 'AI/ML'],
    mode: 'Hybrid',
    cost: 'Free',
    officialLink: 'https://www.spaceappschallenge.org/',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-4',
    name: 'INSPIRE Awards - MANAK (Million Minds Augmenting National Aspirations)',
    organization: 'Department of Science & Technology (DST), Govt. of India',
    category: 'Scholarship',
    description: 'Supports original scientific and technological ideas from school students in Classes 6 to 10/12 with prototype grants and mentorship.',
    eligibility: 'Students aged 10–17 (Classes 6–12)',
    deadline: 'Annual School Nomination Window',
    skillsRequired: ['Scientific Innovation', 'Problem Framing', 'Prototype Building'],
    mode: 'Offline',
    cost: 'Free',
    officialLink: 'https://www.inspireawards-dst.gov.in/',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-5',
    name: 'Devfolio & Unstop Student Hackathons Directory',
    organization: 'Devfolio / Unstop',
    category: 'Buildathon',
    description: 'Curated discovery platforms hosting hundreds of verified student buildathons, ideathons, and coding sprints across India and globally.',
    eligibility: 'High School & College Students',
    deadline: 'Ongoing Weekly Events',
    skillsRequired: ['Programming', 'UI/UX', 'AI Tools', 'Pitching'],
    mode: 'Online',
    cost: 'Free',
    officialLink: 'https://devfolio.co/hackathons',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-6',
    name: 'Google Summer of Code (GSoC)',
    organization: 'Google Open Source',
    category: 'Fellowship',
    description: 'Global, online program focused on bringing new contributors into open-source software development under expert mentorship.',
    eligibility: '18+ Students & Open Source Beginners',
    deadline: 'Annual March–April Application Window',
    skillsRequired: ['Git', 'Python / C++ / JS', 'Open Source Collaboration'],
    mode: 'Online',
    cost: 'Free',
    officialLink: 'https://summerofcode.withgoogle.com/',
    isVerifiedProgram: true,
    isSampleDemo: false,
  },
  {
    id: 'opp-7',
    name: '[Sample Demo] Young AI Builders Virtual Ideathon 2026',
    organization: 'CareerOS Community Sandbox (Demo Listing)',
    category: 'Ideathon',
    description: 'Sample demo listing illustrating how beginner-friendly AI ideathons evaluate problem clarity and prototype logic for Class 10–12 students.',
    eligibility: 'Class 10, Intermediate & 1st Year College Students',
    deadline: 'Sample Rolling Demo',
    skillsRequired: ['Logical Thinking', 'Python Basics', 'Presentation'],
    mode: 'Online',
    cost: 'Free',
    officialLink: 'https://ai.google.dev/',
    isVerifiedProgram: false,
    isSampleDemo: true,
  },
  {
    id: 'opp-8',
    name: '[Sample Demo] Junior Python & Data Analytics Summer Workshop',
    organization: 'CareerOS Learning Lab (Demo Listing)',
    category: 'Workshop',
    description: 'Sample demo bootcamp entry demonstrating structured weekend workshops on NumPy, Pandas, and introductory ML.',
    eligibility: 'Beginners with Basic Algebra Knowledge',
    deadline: 'Sample Next Monday',
    skillsRequired: ['Mathematics Basics', 'Curiosity'],
    mode: 'Online',
    cost: 'Free',
    officialLink: 'https://www.python.org/',
    isVerifiedProgram: false,
    isSampleDemo: true,
  },
];

const DEMO_WEEKLY_PLAN: WeeklyPlan = {
  weekLabel: 'Week 10 • Foundation & Python Momentum',
  summary: 'Tailored for Rahul (Class 10 → AI Engineer, 2 hrs/day): Focus on bridging Python data structures with 3Blue1Brown visual linear algebra while completing your first Matplotlib project milestone.',
  priorityActions: [
    {
      id: 'pa-1',
      title: 'Complete 3Blue1Brown Linear Algebra Chapters 1–4',
      reason: 'Builds geometric intuition for vectors & matrices before tackling NumPy arrays.',
      completed: true,
    },
    {
      id: 'pa-2',
      title: 'Add Matplotlib Progress Chart to Your Math Quiz Coach Project',
      reason: 'Moves your active project from 50% to 75% completion and builds data visualization skills.',
      completed: false,
    },
    {
      id: 'pa-3',
      title: 'Solve 5 Python Dictionary & List Comprehension Exercises',
      reason: 'Strengthens Python fluency (currently 35%) needed for data preprocessing.',
      completed: false,
    },
  ],
  dailyTargets: [
    { day: 'Monday', focus: 'Python Dictionaries & Nested Data + 30m Logic Puzzles', duration: '2 hrs', completed: true },
    { day: 'Tuesday', focus: '3Blue1Brown Vectors & Linear Combinations + Notes', duration: '2 hrs', completed: true },
    { day: 'Wednesday', focus: 'Build Quiz Score CSV Logger in Python', duration: '2 hrs', completed: false },
    { day: 'Thursday', focus: 'Matplotlib Line & Bar Chart Integration', duration: '2 hrs', completed: false },
    { day: 'Friday', focus: 'Khan Academy Probability Basics (Conditional Probability)', duration: '2 hrs', completed: false },
    { day: 'Saturday', focus: 'Mini Hackathon Sprint: Refactor & Push Project to GitHub', duration: '2 hrs', completed: false },
    { day: 'Sunday', focus: 'Weekly Review with CareerOS AI Agent & Light Revision', duration: '1.5 hrs', completed: false },
  ],
  projectTask: {
    title: 'AI Study Habit & Math Quiz Coach',
    deliverable: 'Generate a PNG accuracy-by-topic chart using Matplotlib after every 10-question quiz session.',
    completed: false,
  },
  recommendedResources: [
    { title: '3Blue1Brown: Vectors, what even are they?', url: 'https://www.youtube.com/watch?v=fNk_zzaMoSs', type: 'Video' },
    { title: 'Matplotlib Pyplot Official Tutorial', url: 'https://matplotlib.org/stable/tutorials/pyplot.html', type: 'Docs' },
  ],
  upcomingDeadlines: [
    { title: 'Kaggle Titanic Starter Notebook Submission (Self-Goal)', date: 'In 12 Days' },
    { title: 'INSPIRE-MANAK Idea Brainstorm Draft', date: 'End of Month' },
  ],
  achievementGoal: 'Reach 45% Python proficiency and complete Stage 3 Linear Algebra intuition.',
};

// ============================================================================
// 4. ASSESSMENT QUIZ QUESTIONS
// ============================================================================

const ASSESSMENT_QUESTIONS = [
  {
    id: 'q1',
    section: 'Interests & Curiosity',
    question: 'When you have free time on a weekend, which activity excites you most?',
    options: [
      { label: 'Solving math puzzles, coding challenges, or building small scripts', tag: 'AI/CS' },
      { label: 'Designing posters, interfaces, or editing creative videos', tag: 'Design' },
      { label: 'Reading about startups, finance, or organizing school events', tag: 'Business' },
      { label: 'Understanding how machines, circuits, or biology systems work', tag: 'Engineering/Bio' },
    ],
  },
  {
    id: 'q2',
    section: 'Logical & Quantitative Aptitude',
    question: 'Pattern Check: If a machine learning model halves its error rate every 2 training epochs, starting from 64%, what is the error rate after 6 epochs?',
    options: [
      { label: '8% (Three halvings: 64 → 32 → 16 → 8)', tag: 'Correct-Logic' },
      { label: '16% (Two halvings)', tag: 'Partial-Logic' },
      { label: '32% (One halving)', tag: 'Basic-Logic' },
      { label: '4% (Four halvings)', tag: 'Partial-Logic' },
    ],
  },
  {
    id: 'q3',
    section: 'Logical & Algorithmic Thinking',
    question: 'You have 1,000 sorted student records and need to find one specific roll number as fast as possible. Which strategy is smartest?',
    options: [
      { label: 'Check the middle record and repeatedly eliminate half the remaining list (Binary Search)', tag: 'Optimal-Algo' },
      { label: 'Check every record one by one from #1 to #1,000', tag: 'Linear-Algo' },
      { label: 'Pick random roll numbers until you get lucky', tag: 'Random' },
      { label: 'Sort the list again before looking', tag: 'Redundant' },
    ],
  },
  {
    id: 'q4',
    section: 'Work Style & Personality',
    question: 'How do you prefer tackling a complex problem you have never seen before?',
    options: [
      { label: 'Break it into smaller logical sub-problems and experiment step by step', tag: 'Builder' },
      { label: 'Research deeply and understand all theory before writing anything', tag: 'Researcher' },
      { label: 'Brainstorm visually with diagrams and discuss with teammates', tag: 'Collaborator' },
      { label: 'Look for existing tools and quickly assemble a working prototype', tag: 'Pragmatist' },
    ],
  },
  {
    id: 'q5',
    section: 'Technical Comfort Level',
    question: 'Which statement best describes your current programming & data comfort?',
    options: [
      { label: 'I know basic syntax/loops in Python or another language and want to build real projects', tag: 'Beginner-Coder' },
      { label: 'I am completely new to coding, though I enjoy math and logic', tag: 'Zero-Code' },
      { label: 'I have already built apps, APIs, or trained basic ML models', tag: 'Intermediate-Coder' },
      { label: 'I prefer no-code tools, communication, and strategy over heavy coding', tag: 'Non-Tech' },
    ],
  },
];

// ============================================================================
// 5. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Navigation & UI State
  const [activePage, setActivePage] = useState<PageRoute>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Auth & Persistence State
  const [user, setUser] = useState<any>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Core Student Data State (Initialized with Rahul Demo so app works immediately in incognito)
  const [profile, setProfile] = useState<StudentProfile>(DEMO_PROFILE_RAHUL);
  const [recommendations, setRecommendations] = useState<CareerRecommendation[]>(DEMO_CAREER_RECOMMENDATIONS);
  const [roadmap, setRoadmap] = useState<RoadmapMilestone[]>(DEMO_ROADMAP_AI_ENGINEER);
  const [projects, setProjects] = useState<ProjectBlueprint[]>(INITIAL_PROJECTS);
  const [bookmarks, setBookmarks] = useState<string[]>(['opp-1', 'opp-2']);
  const [applications, setApplications] = useState<Record<string, 'Saved' | 'Applied' | 'Interviewing' | 'Selected'>>({
    'opp-2': 'Applied',
  });
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan>(DEMO_WEEKLY_PLAN);
  const [agentMessages, setAgentMessages] = useState<AgentMessage[]>([
    {
      id: 'msg-welcome',
      role: 'assistant',
      content: `Hi Rahul! I've analyzed your Class 10 background, strong Mathematics foundation, and 2-hour daily study schedule toward becoming an **AI Engineer**. You're already 20% through your roadmap with a 9-day streak! What would you like to focus on today?`,
      reasoning: 'Grounded in your saved profile (Class 10, Maths & CS strengths, 2 hrs/day) and Stage 3 roadmap status.',
      timestamp: 'Just now',
    },
  ]);

  // Helper Toast Trigger
  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ============================================================================
  // FIREBASE AUTH & FIRESTORE SYNC
  // ============================================================================

  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof (window as any).__initial_auth_token !== 'undefined' && (window as any).__initial_auth_token) {
          await signInWithCustomToken(auth, (window as any).__initial_auth_token);
        }
      } catch (e) {
        console.warn('Custom token sign-in skipped:', e);
      }
    };
    initAuth();

    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsub();
  }, []);

  // Load user's saved data from Firestore if authenticated (non-anonymous or custom token)
  useEffect(() => {
    if (!user || user.isAnonymous || !db) return;

    const profileRef = doc(db, 'artifacts', appId, 'users', user.uid, 'studentProfiles', 'main');
    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as StudentProfile);
        }
      },
      (err) => console.warn('Profile sync error:', err)
    );

    const roadmapRef = doc(db, 'artifacts', appId, 'users', user.uid, 'roadmaps', 'active');
    const unsubRoadmap = onSnapshot(
      roadmapRef,
      (snap) => {
        if (snap.exists() && snap.data().milestones) {
          setRoadmap(snap.data().milestones);
        }
      },
      (err) => console.warn('Roadmap sync error:', err)
    );

    return () => {
      unsubProfile();
      unsubRoadmap();
    };
  }, [user]);

  // Persist helper to Firestore when signed in
  const persistToCloud = async (collectionName: string, docId: string, payload: any) => {
    if (!user || user.isAnonymous || !db) return;
    try {
      await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, collectionName, docId), payload, { merge: true });
    } catch (err) {
      console.warn(`Cloud save skipped for ${collectionName}:`, err);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      setAuthError('Firebase Auth is not configured in this preview environment. Use Demo Mode to explore all features!');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      if (authMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, authEmail, authPassword);
        const freshProfile: StudentProfile = {
          ...profile,
          name: authEmail.split('@')[0] || 'Student',
          isDemo: false,
        };
        setProfile(freshProfile);
        await setDoc(doc(db, 'artifacts', appId, 'users', cred.user.uid, 'studentProfiles', 'main'), freshProfile);
        showToast('Account created! Let’s personalize your CareerOS profile.');
        setAuthModalOpen(false);
        setActivePage('onboarding');
      } else {
        await signInWithEmailAndPassword(auth, authEmail, authPassword);
        showToast('Welcome back to CareerOS!');
        setAuthModalOpen(false);
        setActivePage('dashboard');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed. Try Demo Mode anytime.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
    }
    setProfile(DEMO_PROFILE_RAHUL);
    setRoadmap(DEMO_ROADMAP_AI_ENGINEER);
    setActivePage('landing');
    showToast('Signed out. Switched back to Rahul Demo Mode.', 'info');
  };

  const launchDemoMode = (targetPage: PageRoute = 'dashboard') => {
    setProfile(DEMO_PROFILE_RAHUL);
    setRecommendations(DEMO_CAREER_RECOMMENDATIONS);
    setRoadmap(DEMO_ROADMAP_AI_ENGINEER);
    setWeeklyPlan(DEMO_WEEKLY_PLAN);
    setActivePage(targetPage);
    showToast('Demo Mode Active: Exploring Rahul’s Class 10 → AI Engineer journey!', 'info');
  };

  // ============================================================================
  // COMPUTED ANALYTICS & DASHBOARD METRICS
  // ============================================================================

  const completedMilestonesCount = useMemo(
    () => roadmap.filter((m) => m.completed).length,
    [roadmap]
  );

  const roadmapCompletionPct = useMemo(
    () => (roadmap.length ? Math.round((completedMilestonesCount / roadmap.length) * 100) : 0),
    [completedMilestonesCount, roadmap.length]
  );

  const avgSkillScore = useMemo(() => {
    if (!profile.currentSkills.length) return 0;
    const sum = profile.currentSkills.reduce((acc, s) => acc + s.level, 0);
    return Math.round(sum / profile.currentSkills.length);
  }, [profile.currentSkills]);

  const careerReadinessScore = useMemo(() => {
    const projectBonus = Math.min(20, projects.length * 8);
    return Math.min(100, Math.round(roadmapCompletionPct * 0.5 + avgSkillScore * 0.35 + projectBonus));
  }, [roadmapCompletionPct, avgSkillScore, projects.length]);

  const toggleMilestoneComplete = (id: string) => {
    const updated = roadmap.map((ms) =>
      ms.id === id ? { ...ms, completed: !ms.completed } : ms
    );
    setRoadmap(updated);
    persistToCloud('roadmaps', 'active', { milestones: updated, goal: profile.careerAmbition });

    const toggled = updated.find((m) => m.id === id);
    if (toggled?.completed) {
      // Slightly boost related skills dynamically
      const updatedSkills = profile.currentSkills.map((sk, idx) =>
        idx < 3 ? { ...sk, level: Math.min(100, sk.level + 4) } : sk
      );
      const updatedProfile = { ...profile, currentSkills: updatedSkills };
      setProfile(updatedProfile);
      persistToCloud('studentProfiles', 'main', updatedProfile);
      showToast(`Milestone "${toggled.title}" completed! Career Readiness updated.`);
    }
  };

  const handleSelectCareerGoal = (newGoal: string) => {
    const updatedProfile = { ...profile, careerAmbition: newGoal };
    setProfile(updatedProfile);
    persistToCloud('studentProfiles', 'main', updatedProfile);
    showToast(`Active Career Goal updated to ${newGoal}!`);
  };

  // ============================================================================
  // NAVIGATION CONFIG
  // ============================================================================

  const navItems: { id: PageRoute; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'discovery', label: 'AI Career Discovery', icon: <Compass className="w-4 h-4" /> },
    { id: 'roadmap', label: 'Career Roadmap', icon: <Map className="w-4 h-4" /> },
    { id: 'learn', label: 'Learn & Upskill', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'projects', label: 'Project Builder', icon: <Code2 className="w-4 h-4" /> },
    { id: 'opportunities', label: 'Opportunities Hub', icon: <Trophy className="w-4 h-4" /> },
    { id: 'weekly', label: 'Weekly AI Plan', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'agent', label: 'AI Career Agent', icon: <Bot className="w-4 h-4" />, badge: 'AI' },
    { id: 'onboarding', label: 'Student Profile', icon: <User className="w-4 h-4" /> },
  ];

  // ============================================================================
  // RENDER HELPERS
  // ============================================================================

  return (
    <div className="min-h-screen bg-[#060918] text-slate-100 font-sans selection:bg-purple-500/30 selection:text-purple-200 overflow-x-hidden">
      {/* Ambient Background Gradients */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full bg-purple-700/15 blur-[130px]" />
        <div className="absolute top-1/3 -right-40 w-[520px] h-[520px] rounded-full bg-indigo-600/15 blur-[140px]" />
        <div className="absolute -bottom-40 left-1/3 w-[480px] h-[480px] rounded-full bg-blue-600/10 blur-[130px]" />
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md animate-fade-in">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl ${
              toastMessage.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                : toastMessage.type === 'info'
                ? 'bg-indigo-950/90 border-indigo-400/40 text-indigo-100'
                : 'bg-emerald-950/90 border-emerald-400/40 text-emerald-100'
            }`}
          >
            <Sparkles className="w-5 h-5 shrink-0 text-purple-300" />
            <p className="text-sm font-medium">{toastMessage.text}</p>
          </div>
        </div>
      )}

      {/* ======================================================================
          LANDING PAGE VIEW
         ====================================================================== */}
      {activePage === 'landing' ? (
        <LandingPage
          onGetStarted={() => setActivePage('onboarding')}
          onExploreCareers={() => setActivePage('discovery')}
          onLaunchDemo={() => launchDemoMode('dashboard')}
          onOpenAuth={() => {
            setAuthMode('login');
            setAuthModalOpen(true);
          }}
        />
      ) : (
        /* ====================================================================
           AUTHENTICATED / DEMO APP SHELL
           ==================================================================== */
        <div className="relative z-10 flex min-h-screen">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:fixed lg:inset-y-0 border-r border-white/10 bg-[#080C21]/85 backdrop-blur-2xl">
            {/* Brand Logo */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
              <button
                onClick={() => setActivePage('landing')}
                className="flex items-center gap-3 text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/25 group-hover:scale-105 transition">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-purple-300 bg-clip-text text-transparent">
                    CareerOS
                  </span>
                  <p className="text-[11px] text-slate-400 leading-tight">AI Career Companion</p>
                </div>
              </button>
            </div>

            {/* Active Student Pill */}
            <div className="px-4 pt-4">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white/[0.06] to-purple-500/[0.08] border border-white/10">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-white truncate">{profile.name}</span>
                  {profile.isDemo && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                      Demo Profile
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 truncate">
                  {profile.educationLevel} • {profile.careerAmbition}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-400 rounded-full transition-all duration-500"
                      style={{ width: `${careerReadinessScore}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-indigo-300">{careerReadinessScore}%</span>
                </div>
              </div>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActivePage(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600/30 to-purple-600/30 text-white border border-indigo-400/30 shadow-lg shadow-indigo-950/50'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={isActive ? 'text-indigo-300' : 'text-slate-400'}>{item.icon}</span>
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Bottom Auth / Demo Controls */}
            <div className="p-4 border-t border-white/10 space-y-2">
              {user && !user.isAnonymous ? (
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition"
                >
                  <LogOut className="w-4 h-4" /> Sign Out ({user.email})
                </button>
              ) : (
                <button
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-purple-500/20 transition"
                >
                  <LogIn className="w-4 h-4" /> Save Progress (Sign Up / Login)
                </button>
              )}
            </div>
          </aside>

          {/* Mobile Drawer Sidebar */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div className="relative w-72 max-w-[85vw] bg-[#090D24] border-r border-white/10 flex flex-col p-4 z-10">
                <div className="flex items-center justify-between pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-bold text-white">CareerOS</span>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
                  {navItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium ${
                        activePage === item.id
                          ? 'bg-indigo-600/30 text-white border border-indigo-400/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {item.icon}
                        {item.label}
                      </span>
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          )}

          {/* Main Content Wrapper */}
          <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
            {/* Top Header Bar */}
            <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060918]/80 backdrop-blur-xl px-4 sm:px-8 py-3.5">
              <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setMobileMenuOpen(true)}
                    className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300"
                    aria-label="Open menu"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-base sm:text-lg font-bold text-white capitalize">
                        {navItems.find((n) => n.id === activePage)?.label || 'CareerOS'}
                      </h1>
                      {profile.isDemo && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
                          Demo Mode: Rahul (Class 10)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 hidden sm:block">
                      Target Career: <span className="text-indigo-300 font-medium">{profile.careerAmbition}</span> • {profile.studyHoursPerDay} hrs/day study plan
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {!profile.isDemo && (
                    <button
                      onClick={() => launchDemoMode('dashboard')}
                      className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition"
                    >
                      Load Rahul Demo
                    </button>
                  )}

                  {activePage !== 'agent' && (
                    <button
                      onClick={() => setAgentDrawerOpen(true)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg shadow-purple-600/25 transition"
                    >
                      <Bot className="w-4 h-4" />
                      <span>Ask AI Agent</span>
                    </button>
                  )}
                </div>
              </div>
            </header>

            {/* Active Page Content */}
            <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-7xl w-full mx-auto">
              {activePage === 'dashboard' && (
                <DashboardView
                  profile={profile}
                  roadmap={roadmap}
                  projects={projects}
                  weeklyPlan={weeklyPlan}
                  careerReadinessScore={careerReadinessScore}
                  roadmapCompletionPct={roadmapCompletionPct}
                  onNavigate={setActivePage}
                  onOpenAgent={() => setAgentDrawerOpen(true)}
                />
              )}

              {activePage === 'onboarding' && (
                <OnboardingView
                  profile={profile}
                  onSaveProfile={(updated) => {
                    setProfile(updated);
                    persistToCloud('studentProfiles', 'main', updated);
                    showToast(`Profile saved for ${updated.name}! Dashboard & recommendations synced.`);
                    setActivePage('dashboard');
                  }}
                />
              )}

              {activePage === 'discovery' && (
                <CareerDiscoveryView
                  profile={profile}
                  recommendations={recommendations}
                  onUpdateRecommendations={(recs) => {
                    setRecommendations(recs);
                    persistToCloud('careerRecommendations', 'latest', { items: recs });
                  }}
                  onSelectCareerGoal={handleSelectCareerGoal}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'roadmap' && (
                <RoadmapView
                  profile={profile}
                  roadmap={roadmap}
                  onToggleMilestone={toggleMilestoneComplete}
                  onUpdateRoadmap={(updated) => {
                    setRoadmap(updated);
                    persistToCloud('roadmaps', 'active', { milestones: updated, goal: profile.careerAmbition });
                  }}
                  onSelectCareerGoal={handleSelectCareerGoal}
                  showToast={showToast}
                />
              )}

              {activePage === 'learn' && (
                <LearnUpskillView profile={profile} showToast={showToast} />
              )}

              {activePage === 'projects' && (
                <ProjectBuilderView
                  profile={profile}
                  projects={projects}
                  onUpdateProjects={(updated) => {
                    setProjects(updated);
                    persistToCloud('projects', 'list', { items: updated });
                  }}
                  showToast={showToast}
                />
              )}

              {activePage === 'opportunities' && (
                <OpportunitiesHubView
                  profile={profile}
                  bookmarks={bookmarks}
                  applications={applications}
                  onToggleBookmark={(id) => {
                    const next = bookmarks.includes(id)
                      ? bookmarks.filter((b) => b !== id)
                      : [...bookmarks, id];
                    setBookmarks(next);
                    persistToCloud('bookmarks', 'list', { ids: next });
                    showToast(bookmarks.includes(id) ? 'Removed from bookmarks' : 'Opportunity bookmarked!');
                  }}
                  onUpdateApplication={(id, status) => {
                    const next = { ...applications, [id]: status };
                    setApplications(next);
                    persistToCloud('applications', 'tracker', next);
                    showToast(`Application status updated to "${status}"`);
                  }}
                />
              )}

              {activePage === 'weekly' && (
                <WeeklyPlanView
                  profile={profile}
                  roadmap={roadmap}
                  projects={projects}
                  weeklyPlan={weeklyPlan}
                  onUpdateWeeklyPlan={(updated) => {
                    setWeeklyPlan(updated);
                    persistToCloud('weeklyPlans', 'current', updated);
                  }}
                  showToast={showToast}
                />
              )}

              {activePage === 'agent' && (
                <div className="h-[calc(100vh-9rem)]">
                  <CareerAgentWorkspace
                    profile={profile}
                    roadmap={roadmap}
                    projects={projects}
                    weeklyPlan={weeklyPlan}
                    messages={agentMessages}
                    onUpdateMessages={setAgentMessages}
                    onApproveGoalChange={(newGoal) => {
                      handleSelectCareerGoal(newGoal);
                    }}
                    showToast={showToast}
                  />
                </div>
              )}
            </main>
          </div>
        </div>
      )}

      {/* Slide-Over AI Career Agent Drawer (Accessible from any page) */}
      {agentDrawerOpen && activePage !== 'landing' && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setAgentDrawerOpen(false)}
          />
          <div className="relative w-full max-w-xl bg-[#090D24] border-l border-white/15 h-full z-10 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0B102B]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">CareerOS AI Mentor</h3>
                  <p className="text-[11px] text-indigo-300">Context-aware • Synced with {profile.name}’s profile</p>
                </div>
              </div>
              <button
                onClick={() => setAgentDrawerOpen(false)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <CareerAgentWorkspace
                profile={profile}
                roadmap={roadmap}
                projects={projects}
                weeklyPlan={weeklyPlan}
                messages={agentMessages}
                onUpdateMessages={setAgentMessages}
                onApproveGoalChange={(newGoal) => {
                  handleSelectCareerGoal(newGoal);
                }}
                showToast={showToast}
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl bg-[#0D1330] border border-white/15 p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <h2 className="text-xl font-bold text-white">
                  {authMode === 'signup' ? 'Create CareerOS Account' : 'Welcome Back'}
                </h2>
              </div>
              <button
                onClick={() => setAuthModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-xl font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg transition disabled:opacity-50"
              >
                {authLoading ? 'Please wait...' : authMode === 'signup' ? 'Create Account & Start' : 'Sign In'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-white/10 flex flex-col gap-3 text-center">
              <button
                onClick={() => setAuthMode(authMode === 'signup' ? 'login' : 'signup')}
                className="text-xs text-indigo-300 hover:text-indigo-200"
              >
                {authMode === 'signup'
                  ? 'Already have an account? Sign in'
                  : 'Need an account? Create one free'}
              </button>
              <button
                onClick={() => {
                  setAuthModalOpen(false);
                  launchDemoMode('dashboard');
                }}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200"
              >
                Continue Without Login (Rahul Demo Mode)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PAGE A: LANDING PAGE
// ============================================================================

function LandingPage({
  onGetStarted,
  onExploreCareers,
  onLaunchDemo,
  onOpenAuth,
}: {
  onGetStarted: () => void;
  onExploreCareers: () => void;
  onLaunchDemo: () => void;
  onOpenAuth: () => void;
}) {
  return (
    <div className="relative z-10">
      {/* Top Nav */}
      <header className="border-b border-white/10 bg-[#060918]/75 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/30">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight text-white">CareerOS</span>
              <span className="hidden sm:inline-block ml-2.5 text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/30">
                From Confusion to Career Clarity
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenAuth}
              className="hidden sm:inline-flex px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white transition"
            >
              Sign In
            </button>
            <button
              onClick={onLaunchDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white transition"
            >
              <Play className="w-3.5 h-3.5 text-amber-300" />
              <span>Launch Demo (Rahul)</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-16 pb-20 sm:pt-24 sm:pb-28 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-500/15 border border-purple-400/30 text-purple-200 text-xs sm:text-sm font-medium mb-8">
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span>From Confusion to Career Clarity • Built for Class 10, Intermediate & College Students</span>
        </div>

        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.08]">
          Your Future Starts With{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            One Decision.
          </span>
        </h1>

        <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed">
          Discover your potential. Build your skills. Find your opportunities. Let AI guide your career journey.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={onGetStarted}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-base font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-xl shadow-purple-600/30 transition transform hover:-translate-y-0.5"
          >
            <span>Get Started Free</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            onClick={onExploreCareers}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-base font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white backdrop-blur-xl transition"
          >
            <Compass className="w-5 h-5 text-indigo-400" />
            <span>Explore Careers</span>
          </button>

          <button
            onClick={onLaunchDemo}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl text-base font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 transition"
          >
            <Zap className="w-5 h-5 text-amber-300" />
            <span>Try Rahul’s Live Demo</span>
          </button>
        </div>

        {/* Career Journey Visualization Bar */}
        <div className="mt-16 max-w-5xl mx-auto rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-2xl p-6 sm:p-8 shadow-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-300 mb-6">
            The CareerOS 5-Stage Guidance Engine
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            {[
              { step: '01', title: 'Self-Discovery', desc: 'Map strengths, stream & aptitude', icon: <Compass className="w-5 h-5 text-indigo-400" /> },
              { step: '02', title: 'AI Roadmap', desc: '10-stage education-aware plan', icon: <Map className="w-5 h-5 text-purple-400" /> },
              { step: '03', title: 'Skill Mastery', desc: 'Curated courses & daily targets', icon: <BookOpen className="w-5 h-5 text-pink-400" /> },
              { step: '04', title: 'Real Projects', desc: 'Portfolio blueprints & GitHub', icon: <Code2 className="w-5 h-5 text-blue-400" /> },
              { step: '05', title: 'Opportunities', desc: 'Hackathons, internships & prep', icon: <Trophy className="w-5 h-5 text-amber-400" /> },
            ].map((item) => (
              <div
                key={item.step}
                className="p-4 rounded-2xl bg-[#0B1026]/90 border border-white/10 text-left hover:border-indigo-400/40 transition"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-500">{item.step}</span>
                  {item.icon}
                </div>
                <h3 className="font-bold text-white text-sm">{item.title}</h3>
                <p className="text-xs text-slate-400 mt-1">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 border-t border-white/10">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-4xl font-bold text-white">How CareerOS Works</h2>
          <p className="text-slate-400 mt-3 text-sm sm:text-base">
            Built for students at critical crossroads—after Class 10, during Intermediate, or in College.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: '1. Share Your Starting Point',
              desc: 'Tell CareerOS your education level, favorite subjects, available study hours, and curiosity areas—no prior coding experience required.',
              icon: <GraduationCap className="w-6 h-6 text-indigo-400" />,
            },
            {
              title: '2. Discover & Build Your Roadmap',
              desc: 'Take an interactive AI Career Discovery assessment and get a personalized 10-stage roadmap tailored to your exact academic stage.',
              icon: <Brain className="w-6 h-6 text-purple-400" />,
            },
            {
              title: '3. Execute Weekly with Your AI Mentor',
              desc: 'Chat with an AI Career Agent that remembers your milestones, generates weekly study targets, builds project specs, and tracks hackathons.',
              icon: <Bot className="w-6 h-6 text-pink-400" />,
            },
          ].map((card, i) => (
            <div key={i} className="p-7 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-5">
                {card.icon}
              </div>
              <h3 className="text-lg font-bold text-white mb-2">{card.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{card.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Bento */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 border-t border-white/10">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-4xl font-bold text-white">Everything You Need to Go From Beginner to Builder</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            { title: 'Contextual AI Career Agent', desc: 'Not a generic chatbot—knows your profile, completed milestones, and requires your approval before changing career goals.', tag: 'Core Differentiator' },
            { title: 'Education-Aware Roadmaps', desc: 'A Class 10 student gets stream selection + foundational math + Python, while a college undergrad gets internships & system design.', tag: 'Adaptive AI' },
            { title: 'AI Project Blueprint Builder', desc: 'Turns abstract skills into step-by-step buildable projects with problem statements, features, and GitHub checklists.', tag: 'Portfolio' },
            { title: 'Weekly AI Action Plans', desc: 'Breaks big 2-year goals into 3 weekly priority actions and manageable 2-hour daily study blocks.', tag: 'Execution' },
            { title: 'Verified Opportunities Hub', desc: 'Discover Smart India Hackathon, Kaggle, NASA Space Apps, INSPIRE scholarships, and track your applications.', tag: 'Opportunities' },
            { title: 'Live Readiness Analytics', desc: 'Visual radar and progress charts updating in real time as you complete milestones and upskill.', tag: 'Analytics' },
          ].map((feat, i) => (
            <div key={i} className="p-6 rounded-3xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10">
              <span className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 mb-3">
                {feat.tag}
              </span>
              <h3 className="text-lg font-bold text-white mb-2">{feat.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Demo Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-16 border-t border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Student Journeys</h2>
            <p className="text-sm text-slate-400 mt-1">Illustrative demo stories demonstrating how CareerOS adapts to different academic stages.</p>
          </div>
          <span className="self-start text-xs font-semibold px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
            Clearly Labeled Demo Testimonials
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              name: 'Rahul K. (Preloaded Demo Persona)',
              role: 'Completed Class 10 • Aspiring AI Engineer',
              quote: '“After Class 10 boards, I loved math and computers but had no idea what an AI Engineer actually studies first. CareerOS gave me a 2-hour daily Python + Linear Algebra plan.”',
            },
            {
              name: 'Ananya S. (Sample Demo Story)',
              role: 'Intermediate 2nd Year • Exploring Data Science',
              quote: '“Instead of randomly watching tutorials, the Weekly AI Action Plan helped me finish my first Pandas data visualization project and bookmark beginner Kaggle challenges.”',
            },
            {
              name: 'Karthik R. (Sample Demo Story)',
              role: 'B.Tech 2nd Year • Full-Stack & AI Builder',
              quote: '“The AI Career Agent analyzed my GitHub gaps and generated a step-by-step hackathon project blueprint that I built over two weekends.”',
            },
          ].map((t, idx) => (
            <div key={idx} className="p-6 rounded-3xl bg-white/[0.04] border border-white/10">
              <p className="text-sm text-slate-200 italic leading-relaxed mb-5">{t.quote}</p>
              <div className="pt-4 border-t border-white/10">
                <p className="text-sm font-bold text-white">{t.name}</p>
                <p className="text-xs text-indigo-300 mt-0.5">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#050714] py-12 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-bold text-white">CareerOS</span>
              <p className="text-xs text-slate-400">From Confusion to Career Clarity.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <button onClick={onGetStarted} className="hover:text-white">Onboarding</button>
            <button onClick={onExploreCareers} className="hover:text-white">AI Discovery</button>
            <button onClick={onLaunchDemo} className="hover:text-white">Rahul Demo</button>
            <span>Powered by Gemini AI & Cloud Firestore</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ============================================================================
// PAGE B: MULTI-STEP STUDENT ONBOARDING
// ============================================================================

function OnboardingView({
  profile,
  onSaveProfile,
}: {
  profile: StudentProfile;
  onSaveProfile: (updated: StudentProfile) => void;
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(profile.name);
  const [educationLevel, setEducationLevel] = useState<StudentProfile['educationLevel']>(profile.educationLevel);
  const [stream, setStream] = useState(profile.stream);
  const [favoriteSubjects, setFavoriteSubjects] = useState<string[]>(profile.favoriteSubjects);
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [strengths, setStrengths] = useState<string[]>(profile.strengths);
  const [skillInput, setSkillInput] = useState('');
  const [currentSkills, setCurrentSkills] = useState<{ name: string; level: number }[]>(profile.currentSkills);
  const [careerAmbition, setCareerAmbition] = useState(profile.careerAmbition);
  const [learningStyle, setLearningStyle] = useState(profile.learningStyle);
  const [studyHoursPerDay, setStudyHoursPerDay] = useState(profile.studyHoursPerDay);

  const toggleTag = (list: string[], setList: (v: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const addSkill = () => {
    const trimmed = skillInput.trim();
    if (!trimmed) return;
    if (!currentSkills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setCurrentSkills([...currentSkills, { name: trimmed, level: 40 }]);
    }
    setSkillInput('');
  };

  const handleFinish = () => {
    onSaveProfile({
      ...profile,
      name: name.trim() || 'Student',
      educationLevel,
      stream: stream.trim() || 'General',
      favoriteSubjects,
      interests,
      strengths,
      currentSkills,
      careerAmbition: careerAmbition.trim() || 'AI Engineer',
      learningStyle,
      studyHoursPerDay,
      isDemo: false,
    });
  };

  const totalSteps = 4;

  return (
    <div className="max-w-3xl mx-auto">
      {/* Progress Header */}
      <div className="mb-8 p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Step {step} of {totalSteps} • Student Profile Calibration
          </span>
          <span className="text-xs font-bold text-white">{Math.round((step / totalSteps) * 100)}% Complete</span>
        </div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-300"
            style={{ width: `${(step / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      <div className="p-6 sm:p-8 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-6">
        {step === 1 && (
          <>
            <h2 className="text-2xl font-bold text-white">1. Academic Foundation</h2>
            <p className="text-sm text-slate-400">Help CareerOS tailor recommendations to your exact academic stage.</p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">Student Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">Current Education Level</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(['Class 10', 'Intermediate', 'Diploma', 'Undergraduate', 'Postgraduate'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setEducationLevel(lvl)}
                      className={`p-3.5 rounded-xl border text-sm font-semibold transition text-left ${
                        educationLevel === lvl
                          ? 'bg-indigo-600/30 border-indigo-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Current Stream or Academic Specialization
                </label>
                <input
                  type="text"
                  value={stream}
                  onChange={(e) => setStream(e.target.value)}
                  placeholder="e.g., MPC, BiPC, Commerce, B.Tech CSE, High School General"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-2xl font-bold text-white">2. Favorite Subjects, Interests & Strengths</h2>
            <p className="text-sm text-slate-400">Select all that resonate with you.</p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">Favorite Subjects</label>
              <div className="flex flex-wrap gap-2">
                {['Mathematics', 'Computer Applications', 'Physics', 'Chemistry', 'Biology', 'Economics', 'Statistics', 'English & Writing'].map(
                  (subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleTag(favoriteSubjects, setFavoriteSubjects, subj)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                        favoriteSubjects.includes(subj)
                          ? 'bg-purple-600/30 border-purple-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {subj}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">Interests & Passions</label>
              <div className="flex flex-wrap gap-2">
                {['Artificial Intelligence', 'Problem-Solving', 'Web & App Building', 'Robotics', 'Data & Analytics', 'UI/UX Design', 'Cybersecurity', 'Entrepreneurship'].map(
                  (item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleTag(interests, setInterests, item)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                        interests.includes(item)
                          ? 'bg-indigo-600/30 border-indigo-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">Core Strengths</label>
              <div className="flex flex-wrap gap-2">
                {['Analytical Thinking', 'Pattern Recognition', 'Curiosity', 'Consistency', 'Visual Creativity', 'Team Leadership', 'Communication'].map(
                  (str) => (
                    <button
                      key={str}
                      type="button"
                      onClick={() => toggleTag(strengths, setStrengths, str)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                        strengths.includes(str)
                          ? 'bg-emerald-600/30 border-emerald-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {str}
                    </button>
                  )
                )}
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-2xl font-bold text-white">3. Current Skills & Self-Rating</h2>
            <p className="text-sm text-slate-400">Adjust sliders (0–100%) or add new skills you’re learning.</p>

            <div className="flex gap-2">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                placeholder="Add a skill (e.g., HTML, C++, Public Speaking)"
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={addSkill}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                Add Skill
              </button>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {currentSkills.map((sk, idx) => (
                <div key={sk.name} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-semibold text-white">{sk.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-indigo-300">{sk.level}%</span>
                      <button
                        type="button"
                        onClick={() => setCurrentSkills(currentSkills.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={sk.level}
                    onChange={(e) => {
                      const next = [...currentSkills];
                      next[idx] = { ...sk, level: Number(e.target.value) };
                      setCurrentSkills(next);
                    }}
                    className="w-full accent-indigo-500"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-2xl font-bold text-white">4. Career Ambition & Daily Study Commitment</h2>
            <p className="text-sm text-slate-400">Your AI Career Agent uses this to build realistic weekly schedules.</p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">Target Career Goal</label>
                <input
                  type="text"
                  value={careerAmbition}
                  onChange={(e) => setCareerAmbition(e.target.value)}
                  placeholder="e.g., AI Engineer, Data Scientist, Full-Stack Developer, Product Designer"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white focus:outline-none focus:border-indigo-400"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  {['AI Engineer', 'Data Scientist', 'Full-Stack Software Engineer', 'Robotics Engineer', 'Cybersecurity Analyst'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCareerAmbition(preset)}
                        className="text-xs px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300"
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">Preferred Learning Style</label>
                <select
                  value={learningStyle}
                  onChange={(e) => setLearningStyle(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-[#0D1330] border border-white/15 text-white focus:outline-none focus:border-indigo-400"
                >
                  <option value="Hands-on Projects & Visual Explanations">Hands-on Projects & Visual Explanations</option>
                  <option value="Video Courses & Guided Tutorials">Video Courses & Guided Tutorials</option>
                  <option value="Reading Documentation & Books">Reading Documentation & Books</option>
                  <option value="Interactive Quizzes & Practice Challenges">Interactive Quizzes & Practice Challenges</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-300">Available Study Hours Per Day</label>
                  <span className="text-sm font-bold text-purple-300">{studyHoursPerDay} Hours / Day</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={studyHoursPerDay}
                  onChange={(e) => setStudyHoursPerDay(Number(e.target.value))}
                  className="w-full accent-purple-500"
                />
              </div>
            </div>
          </>
        )}

        {/* Navigation Buttons */}
        <div className="pt-6 border-t border-white/10 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>

          {step < totalSteps ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps, s + 1))}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg"
            >
              Next Step <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white shadow-xl"
            >
              <CheckCircle2 className="w-4 h-4" /> Save Profile & Launch Dashboard
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE C: AI CAREER DISCOVERY ASSESSMENT
// ============================================================================

function CareerDiscoveryView({
  profile,
  recommendations,
  onUpdateRecommendations,
  onSelectCareerGoal,
  onNavigate,
}: {
  profile: StudentProfile;
  recommendations: CareerRecommendation[];
  onUpdateRecommendations: (recs: CareerRecommendation[]) => void;
  onSelectCareerGoal: (goal: string) => void;
  onNavigate: (page: PageRoute) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({
    q1: ASSESSMENT_QUESTIONS[0].options[0].label,
    q2: ASSESSMENT_QUESTIONS[1].options[0].label,
    q3: ASSESSMENT_QUESTIONS[2].options[0].label,
    q4: ASSESSMENT_QUESTIONS[3].options[0].label,
    q5: ASSESSMENT_QUESTIONS[4].options[0].label,
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [confirmGoalModal, setConfirmGoalModal] = useState<string | null>(null);

  const runGeminiAnalysis = async () => {
    setAnalyzing(true);
    try {
      const schema = {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            title: { type: 'STRING' },
            matchScore: { type: 'NUMBER' },
            whyItFits: { type: 'STRING' },
            requiredEducation: { type: 'STRING' },
            essentialSkills: { type: 'ARRAY', items: { type: 'STRING' } },
            difficulty: { type: 'STRING' },
            alternativePaths: { type: 'ARRAY', items: { type: 'STRING' } },
            recommendedStream: { type: 'STRING' },
          },
          required: [
            'id',
            'title',
            'matchScore',
            'whyItFits',
            'requiredEducation',
            'essentialSkills',
            'difficulty',
            'alternativePaths',
            'recommendedStream',
          ],
        },
      };

      const prompt = `Analyze this student's profile and interactive career discovery answers, then recommend the Top 5 suitable career options.
Student Profile:
- Name: ${profile.name}
- Education Level: ${profile.educationLevel}
- Stream: ${profile.stream}
- Favorite Subjects: ${profile.favoriteSubjects.join(', ')}
- Interests: ${profile.interests.join(', ')}
- Strengths: ${profile.strengths.join(', ')}
- Current Ambition: ${profile.careerAmbition}

Assessment Responses:
${ASSESSMENT_QUESTIONS.map((q) => `- ${q.question}: "${answers[q.id] || 'Not answered'}"`).join('\n')}

Provide realistic, encouraging career guidance tailored to ${profile.educationLevel}. For difficulty use one of: "Beginner-Friendly", "Moderate", "Challenging", "Rigorous".`;

      const result = await callGeminiAPI(
        prompt,
        'You are CareerOS AI Career Discovery Counselor. Present recommendations as constructive guidance, never deterministic predictions.',
        schema
      );

      if (Array.isArray(result) && result.length > 0) {
        onUpdateRecommendations(result);
        setShowQuiz(false);
      }
    } catch (err) {
      console.warn('Gemini career discovery fallback used:', err);
      setShowQuiz(false);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Guidance Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-indigo-300 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-300">
            <strong className="text-white">Guidance Note:</strong> Career assessments highlight patterns in your current interests, logic, and strengths to guide exploration—they do not scientifically determine or limit your future.
          </p>
        </div>
        <button
          onClick={() => setShowQuiz(!showQuiz)}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg"
        >
          <Sparkles className="w-4 h-4" />
          {showQuiz ? 'View Top 5 Career Matches' : 'Retake Interactive Assessment'}
        </button>
      </div>

      {/* Interactive Assessment Quiz Section */}
      {showQuiz ? (
        <div className="p-6 sm:p-8 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Interactive AI Career & Aptitude Assessment</h2>
              <p className="text-xs text-slate-400 mt-1">
                Combines interest discovery, logical reasoning, algorithmic thinking, and work style.
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-purple-500/20 text-purple-200">
              5 Questions
            </span>
          </div>

          <div className="space-y-6">
            {ASSESSMENT_QUESTIONS.map((q, idx) => (
              <div key={q.id} className="p-5 rounded-2xl bg-[#0B1026]/80 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    Q{idx + 1} • {q.section}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-semibold text-white">{q.question}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {q.options.map((opt) => {
                    const selected = answers[q.id] === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setAnswers({ ...answers, [q.id]: opt.label })}
                        className={`p-3.5 rounded-xl border text-left text-xs sm:text-sm transition ${
                          selected
                            ? 'bg-indigo-600/30 border-indigo-400 text-white font-medium'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              onClick={runGeminiAnalysis}
              disabled={analyzing}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-xl disabled:opacity-50"
            >
              {analyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Gemini AI Analyzing Your Profile & Answers...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Top 5 Career Matches with AI</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Top 5 Recommended Careers Grid */
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Top 5 AI-Recommended Career Paths for {profile.name}
            </h2>
            <span className="text-xs text-slate-400">
              Based on {profile.educationLevel} • {profile.interests.slice(0, 3).join(', ')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5">
            {recommendations.map((rec, index) => {
              const isCurrentGoal = profile.careerAmbition.toLowerCase() === rec.title.toLowerCase();
              return (
                <div
                  key={rec.id}
                  className={`p-6 rounded-3xl border backdrop-blur-xl transition ${
                    isCurrentGoal
                      ? 'bg-gradient-to-r from-indigo-950/70 to-purple-950/60 border-indigo-400/50 shadow-xl shadow-indigo-950/40'
                      : 'bg-white/[0.04] border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300">
                          #{index + 1} Match ({rec.matchScore}%)
                        </span>
                        <h3 className="text-xl font-bold text-white">{rec.title}</h3>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                          {rec.difficulty}
                        </span>
                        {isCurrentGoal && (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                            Active Career Goal
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">{rec.whyItFits}</p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {!isCurrentGoal ? (
                        <button
                          onClick={() => setConfirmGoalModal(rec.title)}
                          className="px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition"
                        >
                          Set as Career Goal
                        </button>
                      ) : (
                        <button
                          onClick={() => onNavigate('roadmap')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600/30 border border-emerald-400/40 text-emerald-200"
                        >
                          View Roadmap <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 font-semibold block mb-1">Recommended Stream & Education</span>
                      <p className="text-slate-200">{rec.recommendedStream}</p>
                      <p className="text-slate-400 mt-1">{rec.requiredEducation}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold block mb-1.5">Essential Skills to Build</span>
                      <div className="flex flex-wrap gap-1.5">
                        {rec.essentialSkills.map((sk) => (
                          <span key={sk} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-indigo-200">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold block mb-1.5">Alternative Related Paths</span>
                      <div className="flex flex-wrap gap-1.5">
                        {rec.alternativePaths.map((alt) => (
                          <span key={alt} className="px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-400/20 text-purple-200">
                            {alt}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirmation Modal for Changing Career Goal */}
      {confirmGoalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-md w-full p-6 rounded-3xl bg-[#0D1330] border border-white/15 space-y-4">
            <h3 className="text-lg font-bold text-white">Confirm Career Goal Update</h3>
            <p className="text-sm text-slate-300">
              Would you like to update your primary career goal from{' '}
              <strong className="text-indigo-300">{profile.careerAmbition}</strong> to{' '}
              <strong className="text-emerald-300">{confirmGoalModal}</strong>?
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmGoalModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onSelectCareerGoal(confirmGoalModal);
                  setConfirmGoalModal(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white"
              >
                Confirm & Update
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PAGE D: PERSONALIZED CAREER DASHBOARD
// ============================================================================

function DashboardView({
  profile,
  roadmap,
  projects,
  weeklyPlan,
  careerReadinessScore,
  roadmapCompletionPct,
  onNavigate,
  onOpenAgent,
}: {
  profile: StudentProfile;
  roadmap: RoadmapMilestone[];
  projects: ProjectBlueprint[];
  weeklyPlan: WeeklyPlan;
  careerReadinessScore: number;
  roadmapCompletionPct: number;
  onNavigate: (page: PageRoute) => void;
  onOpenAgent: () => void;
}) {
  const completedMilestones = roadmap.filter((m) => m.completed).length;
  const completedWeeklyTasks = weeklyPlan.priorityActions.filter((a) => a.completed).length;

  const learningTrendData = [
    { week: 'Wk 5', hours: 8, readiness: 24 },
    { week: 'Wk 6', hours: 10, readiness: 29 },
    { week: 'Wk 7', hours: 11, readiness: 34 },
    { week: 'Wk 8', hours: 12, readiness: 39 },
    { week: 'Wk 9', hours: 13.5, readiness: 44 },
    { week: 'Wk 10', hours: profile.studyHoursPerDay * 7, readiness: careerReadinessScore },
  ];

  const roadmapStageBars = roadmap.slice(0, 6).map((m) => ({
    name: `S${m.stageNumber}`,
    title: m.title,
    progress: m.completed ? 100 : m.progressNotes ? 45 : 10,
  }));

  return (
    <div className="space-y-6">
      {/* Top Welcome Hero Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-indigo-950/80 via-[#151238] to-purple-950/80 border border-indigo-400/25 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
              {profile.educationLevel} • {profile.stream}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
              <Flame className="w-3.5 h-3.5" /> {profile.streakDays}-Day Learning Streak
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
            Welcome back, {profile.name}!
          </h2>
          <p className="text-sm text-slate-300 max-w-2xl">
            Your active career goal is <strong className="text-indigo-300">{profile.careerAmbition}</strong>. You are dedicating{' '}
            <strong className="text-white">{profile.studyHoursPerDay} hrs/day</strong>—stay consistent and you’ll master Stage 3 ahead of schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate('roadmap')}
            className="px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-white/10 hover:bg-white/15 border border-white/15 text-white transition"
          >
            Continue Roadmap
          </button>
          <button
            onClick={onOpenAgent}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg shadow-purple-600/25"
          >
            <Bot className="w-4 h-4" /> Ask AI Mentor
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">Career Readiness Score</span>
            <Target className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-extrabold text-white">{careerReadinessScore}%</span>
            <span className="text-xs text-emerald-400 font-semibold mb-1">+6% this month</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-purple-400 rounded-full transition-all duration-500"
              style={{ width: `${careerReadinessScore}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">Completed Milestones</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-extrabold text-white">
              {completedMilestones}/{roadmap.length}
            </span>
            <span className="text-xs text-slate-400 mb-1">({roadmapCompletionPct}% done)</span>
          </div>
          <p className="text-xs text-slate-400 mt-3 truncate">
            Next: {roadmap.find((m) => !m.completed)?.title || 'All stages complete!'}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">Skills Tracked</span>
            <Award className="w-5 h-5 text-purple-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-extrabold text-white">{profile.currentSkills.length}</span>
            <span className="text-xs text-purple-300 mb-1">Core competencies</span>
          </div>
          <p className="text-xs text-slate-400 mt-3 truncate">
            Top: {[...profile.currentSkills].sort((a, b) => b.level - a.level)[0]?.name || 'Logic'}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400">Portfolio Projects</span>
            <FolderGit2 className="w-5 h-5 text-pink-400" />
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-extrabold text-white">{projects.length}</span>
            <span className="text-xs text-pink-300 mb-1">Active builds</span>
          </div>
          <button
            onClick={() => onNavigate('projects')}
            className="text-xs text-indigo-300 hover:text-indigo-200 font-semibold mt-3 inline-flex items-center gap-1"
          >
            Build new AI project <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Recharts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Skill Development Radar Chart */}
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-white">Skill Development Matrix</h3>
              <p className="text-xs text-slate-400">Live proficiency breakdown across your core tracks</p>
            </div>
            <button
              onClick={() => onNavigate('learn')}
              className="text-xs font-semibold text-indigo-300 hover:text-indigo-200"
            >
              Skill Gap Analysis →
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={profile.currentSkills.map((s) => ({ subject: s.name, score: s.level }))}>
                <PolarGrid stroke="rgba(255,255,255,0.12)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} />
                <Radar
                  name="Proficiency"
                  dataKey="score"
                  stroke="#818cf8"
                  fill="#8b5cf6"
                  fillOpacity={0.4}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1330',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    color: '#fff',
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Learning Progress & Readiness Trend */}
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-white">Readiness & Study Consistency</h3>
              <p className="text-xs text-slate-400">6-week career readiness trajectory</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300">
              On Track
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={learningTrendData}>
                <defs>
                  <linearGradient id="readinessGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D1330',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    color: '#fff',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="readiness"
                  name="Readiness %"
                  stroke="#a78bfa"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#readinessGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Weekly AI Report, Recommended Actions & Roadmap Stage Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly AI Career Report */}
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <h3 className="text-base font-bold text-white">Weekly AI Career Report</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">{weeklyPlan.summary}</p>
            <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-400/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 block mb-1">
                Weekly Achievement Target
              </span>
              <p className="text-xs text-white font-medium">{weeklyPlan.achievementGoal}</p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('weekly')}
            className="mt-5 w-full py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-white transition"
          >
            Open Full Weekly Plan ({completedWeeklyTasks}/{weeklyPlan.priorityActions.length} Priorities Done)
          </button>
        </div>

        {/* Recommended Next Actions */}
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <h3 className="text-base font-bold text-white mb-4">Recommended Next Actions</h3>
          <div className="space-y-3">
            {weeklyPlan.priorityActions.map((act) => (
              <div
                key={act.id}
                className="p-3.5 rounded-2xl bg-[#0B1026]/80 border border-white/10 flex items-start gap-3"
              >
                {act.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`text-xs font-semibold ${act.completed ? 'line-through text-slate-500' : 'text-white'}`}>
                    {act.title}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">{act.reason}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Roadmap Stages Bar & Deadlines */}
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-white mb-1">Roadmap Stage Progress</h3>
            <p className="text-xs text-slate-400 mb-3">Stages 1–6 completion overview</p>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={roadmapStageBars}>
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1330',
                      borderColor: 'rgba(255,255,255,0.15)',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="progress" name="Stage %" radius={[6, 6, 0, 0]}>
                    {roadmapStageBars.map((entry, idx) => (
                      <Cell key={idx} fill={entry.progress === 100 ? '#34d399' : '#818cf8'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10">
            <span className="text-[11px] font-bold text-slate-400 uppercase block mb-2">Upcoming Deadlines</span>
            {weeklyPlan.upcomingDeadlines.map((d, i) => (
              <div key={i} className="flex items-center justify-between text-xs py-1">
                <span className="text-slate-200 truncate pr-2">{d.title}</span>
                <span className="text-amber-300 font-semibold shrink-0">{d.date}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE E: AI CAREER ROADMAP
// ============================================================================

function RoadmapView({
  profile,
  roadmap,
  onToggleMilestone,
  onUpdateRoadmap,
  onSelectCareerGoal,
  showToast,
}: {
  profile: StudentProfile;
  roadmap: RoadmapMilestone[];
  onToggleMilestone: (id: string) => void;
  onUpdateRoadmap: (updated: RoadmapMilestone[]) => void;
  onSelectCareerGoal: (goal: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [regenerating, setRegenerating] = useState(false);
  const [newGoalInput, setNewGoalInput] = useState(profile.careerAmbition);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customAssignment, setCustomAssignment] = useState('');
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const handleRegenerateRoadmap = async () => {
    setRegenerating(true);
    if (newGoalInput.trim() && newGoalInput.trim() !== profile.careerAmbition) {
      onSelectCareerGoal(newGoalInput.trim());
    }

    try {
      const targetCareer = newGoalInput.trim() || profile.careerAmbition;
      const schema = {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            stageNumber: { type: 'NUMBER' },
            title: { type: 'STRING' },
            objectives: { type: 'ARRAY', items: { type: 'STRING' } },
            requiredSkills: { type: 'ARRAY', items: { type: 'STRING' } },
            resources: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  title: { type: 'STRING' },
                  url: { type: 'STRING' },
                },
                required: ['title', 'url'],
              },
            },
            estimatedDuration: { type: 'STRING' },
            practicalAssignment: { type: 'STRING' },
          },
          required: [
            'id',
            'stageNumber',
            'title',
            'objectives',
            'requiredSkills',
            'resources',
            'estimatedDuration',
            'practicalAssignment',
          ],
        },
      };

      const prompt = `Generate a personalized 10-stage career roadmap for becoming a "${targetCareer}".
Student Profile:
- Education Level: ${profile.educationLevel}
- Stream: ${profile.stream}
- Available Study Time: ${profile.studyHoursPerDay} hours/day
- Current Skills: ${profile.currentSkills.map((s) => `${s.name} (${s.level}%)`).join(', ')}

IMPORTANT: Tailor the roadmap specifically for a student at the "${profile.educationLevel}" level (include academic stream guidance if Class 10/Intermediate, or internship/thesis guidance if Undergraduate/Postgraduate). Include genuine official documentation or reputable free learning URLs.`;

      const generated = await callGeminiAPI(
        prompt,
        'You are CareerOS Curriculum Architect. Generate structured, realistic, actionable 10-stage career roadmaps.',
        schema
      );

      if (Array.isArray(generated) && generated.length > 0) {
        const formatted: RoadmapMilestone[] = generated.map((item: any, idx: number) => ({
          ...item,
          id: item.id || `ms-gen-${Date.now()}-${idx}`,
          stageNumber: idx + 1,
          completed: false,
          progressNotes: '',
        }));
        onUpdateRoadmap(formatted);
        showToast(`Generated fresh 10-stage ${targetCareer} roadmap tailored for ${profile.educationLevel}!`);
      }
    } catch (err) {
      console.warn('Roadmap regeneration error:', err);
      showToast('Could not reach Gemini API right now. Keeping current roadmap.', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleAddCustomGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const newItem: RoadmapMilestone = {
      id: `ms-custom-${Date.now()}`,
      stageNumber: roadmap.length + 1,
      title: customTitle.trim(),
      objectives: ['Personal student milestone added to career roadmap'],
      requiredSkills: ['Self-Directed Learning'],
      resources: [{ title: 'Official Documentation', url: 'https://devdocs.io/' }],
      estimatedDuration: '2 Weeks',
      practicalAssignment: customAssignment.trim() || 'Complete personal practice deliverable.',
      completed: false,
      progressNotes: '',
      isCustom: true,
    };
    onUpdateRoadmap([...roadmap, newItem]);
    setCustomTitle('');
    setCustomAssignment('');
    setShowAddCustom(false);
    showToast('Personal milestone added to your roadmap!');
  };

  return (
    <div className="space-y-6">
      {/* Roadmap Header & Controls */}
      <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30">
              Tailored for {profile.educationLevel}
            </span>
            <span className="text-xs text-slate-400">• {profile.studyHoursPerDay} hrs/day pace</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            {profile.careerAmbition} — Personalized Career Roadmap
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={newGoalInput}
            onChange={(e) => setNewGoalInput(e.target.value)}
            placeholder="Change career goal..."
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-400"
          />
          <button
            onClick={handleRegenerateRoadmap}
            disabled={regenerating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            {regenerating ? 'Generating...' : 'Regenerate with AI'}
          </button>
          <button
            onClick={() => setShowAddCustom(!showAddCustom)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white"
          >
            <Plus className="w-4 h-4" /> Add Goal
          </button>
        </div>
      </div>

      {/* Add Personal Milestone Form */}
      {showAddCustom && (
        <form
          onSubmit={handleAddCustomGoal}
          className="p-5 rounded-3xl bg-indigo-950/40 border border-indigo-400/30 space-y-4"
        >
          <h3 className="text-sm font-bold text-white">Add Personal Milestone</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Milestone title (e.g., Complete School Science Fair AI Demo)"
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              value={customAssignment}
              onChange={(e) => setCustomAssignment(e.target.value)}
              placeholder="Practical deliverable or assignment"
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCustom(false)}
              className="px-4 py-2 rounded-xl text-xs text-slate-300 bg-white/5"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white">
              Add to Roadmap
            </button>
          </div>
        </form>
      )}

      {/* Timeline Stages */}
      <div className="space-y-4">
        {roadmap.map((ms) => (
          <div
            key={ms.id}
            className={`p-6 rounded-3xl border transition backdrop-blur-xl ${
              ms.completed
                ? 'bg-emerald-950/20 border-emerald-500/30'
                : 'bg-white/[0.04] border-white/10 hover:border-indigo-400/30'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <button
                  onClick={() => onToggleMilestone(ms.id)}
                  className={`mt-1 w-7 h-7 rounded-xl flex items-center justify-center border transition shrink-0 ${
                    ms.completed
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-white/5 border-white/20 text-transparent hover:border-indigo-400'
                  }`}
                  title="Toggle milestone completion"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                </button>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-300">
                      Stage {ms.stageNumber}
                    </span>
                    <span className="text-xs text-slate-400">• {ms.estimatedDuration}</span>
                    {ms.isCustom && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200">
                        Personal Goal
                      </span>
                    )}
                    {ms.completed && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                        Completed
                      </span>
                    )}
                  </div>
                  <h3 className={`text-lg font-bold mt-1 ${ms.completed ? 'text-emerald-100' : 'text-white'}`}>
                    {ms.title}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => {
                  setEditingNotesId(editingNotesId === ms.id ? null : ms.id);
                  setNotesDraft(ms.progressNotes || '');
                }}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300"
              >
                <Edit3 className="w-3.5 h-3.5" /> {ms.progressNotes ? 'Edit Notes' : 'Log Progress'}
              </button>
            </div>

            <div className="mt-4 sm:pl-11 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <span className="font-semibold text-slate-400 block">Learning Objectives</span>
                <ul className="space-y-1 text-slate-200 list-disc pl-4">
                  {ms.objectives.map((obj, i) => (
                    <li key={i}>{obj}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <span className="font-semibold text-slate-400 block">Required Skills & Resources</span>
                <div className="flex flex-wrap gap-1.5">
                  {ms.requiredSkills.map((s) => (
                    <span key={s} className="px-2.5 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-400/20">
                      {s}
                    </span>
                  ))}
                </div>
                <div className="space-y-1 pt-1">
                  {ms.resources.map((r, idx) => (
                    <a
                      key={idx}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-indigo-300 hover:text-indigo-200 underline"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{r.title}</span>
                    </a>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#0B1026]/80 border border-white/10">
                <span className="font-semibold text-purple-300 block mb-1">Practical Assignment</span>
                <p className="text-slate-200 leading-relaxed">{ms.practicalAssignment}</p>
              </div>
            </div>

            {/* Saved Progress Notes Display */}
            {ms.progressNotes && editingNotesId !== ms.id && (
              <div className="mt-3 sm:ml-11 p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-300">
                <strong className="text-indigo-300">Student Note:</strong> {ms.progressNotes}
              </div>
            )}

            {/* Edit Notes Drawer */}
            {editingNotesId === ms.id && (
              <div className="mt-3 sm:ml-11 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Write what you learned or link your practice code..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
                />
                <button
                  onClick={() => {
                    const updated = roadmap.map((item) =>
                      item.id === ms.id ? { ...item, progressNotes: notesDraft } : item
                    );
                    onUpdateRoadmap(updated);
                    setEditingNotesId(null);
                    showToast('Progress note saved!');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white"
                >
                  Save Note
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE F: LEARN & UPSKILL HUB
// ============================================================================

function LearnUpskillView({
  profile,
  showToast,
}: {
  profile: StudentProfile;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedChallenge, setSelectedChallenge] = useState(0);
  const [challengeAnswer, setChallengeAnswer] = useState<number | null>(null);

  const challenges = [
    {
      title: 'Python List Comprehension & Filtering',
      prompt: 'Given scores = [45, 82, 91, 60, 74], which Python expression produces [82, 91, 74]?',
      options: [
        '[s for s in scores if s > 70]',
        '[s > 70 for s in scores]',
        'scores.filter(70)',
        '[for s in scores: s > 70]',
      ],
      correctIndex: 0,
      explanation: 'List comprehensions in Python follow [expression for item in iterable if condition].',
    },
    {
      title: 'AI Vector Dot Product Intuition',
      prompt: 'What is the dot product of vector A = [2, 3] and vector B = [4, 1]?',
      options: ['11 (2×4 + 3×1)', '14 (2+3+4+1)', '24 (2×3×4×1)', '[8, 3]'],
      correctIndex: 0,
      explanation: 'The dot product multiplies corresponding components and sums them: (2 × 4) + (3 × 1) = 8 + 3 = 11.',
    },
  ];

  const filteredResources = LEARNING_RESOURCES.filter(
    (r) => categoryFilter === 'All' || r.category === categoryFilter
  );

  // Skill Gap Analysis
  const skillGaps = profile.currentSkills
    .filter((s) => s.level < 60)
    .sort((a, b) => a.level - b.level);

  return (
    <div className="space-y-6">
      {/* Skill Gap Analysis & Interactive Mini Practice */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          <div className="flex items-center gap-2 mb-2">
            <Target className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg font-bold text-white">AI Skill Gap Analysis ({profile.careerAmbition})</h2>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Priority skills below 60% proficiency benchmark for your next career stage:
          </p>

          <div className="space-y-3.5">
            {skillGaps.length > 0 ? (
              skillGaps.map((gap) => (
                <div key={gap.name} className="p-3.5 rounded-2xl bg-[#0B1026]/80 border border-white/10">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-white">{gap.name}</span>
                    <span className="text-amber-300 font-semibold">
                      Current: {gap.level}% → Target: 75%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-pink-500 rounded-full"
                      style={{ width: `${gap.level}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-emerald-300">All tracked skills are above 60%! Ready for advanced projects.</p>
            )}
          </div>
        </div>

        {/* Interactive Practice Challenge */}
        <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-950/60 to-purple-950/50 border border-indigo-400/25 backdrop-blur-xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-indigo-300" />
              <h3 className="text-base font-bold text-white">Daily 2-Minute Skill Challenge</h3>
            </div>
            <div className="flex gap-1.5">
              {challenges.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setSelectedChallenge(idx);
                    setChallengeAnswer(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    selectedChallenge === idx ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  #{idx + 1}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs font-semibold text-indigo-300 mb-1">{challenges[selectedChallenge].title}</p>
          <p className="text-sm text-white font-medium mb-3">{challenges[selectedChallenge].prompt}</p>

          <div className="space-y-2">
            {challenges[selectedChallenge].options.map((opt, idx) => {
              const isPicked = challengeAnswer === idx;
              const isCorrect = challenges[selectedChallenge].correctIndex === idx;
              return (
                <button
                  key={opt}
                  onClick={() => {
                    setChallengeAnswer(idx);
                    if (isCorrect) showToast('Correct! +5 XP added to daily momentum.');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-mono border transition ${
                    isPicked
                      ? isCorrect
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                        : 'bg-rose-500/25 border-rose-400 text-rose-100'
                      : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {challengeAnswer !== null && (
            <p className="mt-3 text-xs text-slate-300 bg-black/30 p-3 rounded-xl">
              {challenges[selectedChallenge].explanation}
            </p>
          )}
        </div>
      </div>

      {/* Curated Verified Learning Hub */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Curated Free Learning Resources</h2>
            <p className="text-xs text-slate-400">Verified courses, YouTube playlists, and official documentation.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {['All', 'Programming', 'Mathematics', 'AI & Machine Learning', 'Generative AI', 'Documentation'].map(
              (cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    categoryFilter === cat
                      ? 'bg-indigo-600 border-indigo-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredResources.map((res) => (
            <div
              key={res.id}
              className="p-5 rounded-3xl bg-white/[0.04] border border-white/10 hover:border-indigo-400/40 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                    {res.category}
                  </span>
                  <span className="text-[11px] text-emerald-300 font-semibold">{res.cost} • {res.level}</span>
                </div>
                <h3 className="text-base font-bold text-white mb-1">{res.title}</h3>
                <p className="text-xs text-purple-300 font-medium mb-2">{res.provider}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{res.description}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {res.duration}
                </span>
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-indigo-600 text-white transition"
                >
                  <span>Open Resource</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE G: AI PROJECT BUILDER
// ============================================================================

function ProjectBuilderView({
  profile,
  projects,
  onUpdateProjects,
  showToast,
}: {
  profile: StudentProfile;
  projects: ProjectBlueprint[];
  onUpdateProjects: (updated: ProjectBlueprint[]) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [careerGoal, setCareerGoal] = useState(profile.careerAmbition);
  const [techStack, setTechStack] = useState('Python + Matplotlib + Gemini API');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [generating, setGenerating] = useState(false);

  const handleGenerateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const schema = {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          problemStatement: { type: 'STRING' },
          technologies: { type: 'ARRAY', items: { type: 'STRING' } },
          features: { type: 'ARRAY', items: { type: 'STRING' } },
          stepTexts: { type: 'ARRAY', items: { type: 'STRING' } },
          estimatedTime: { type: 'STRING' },
          expectedOutcome: { type: 'STRING' },
          githubChecklist: { type: 'ARRAY', items: { type: 'STRING' } },
          portfolioTips: { type: 'STRING' },
        },
        required: [
          'title',
          'description',
          'problemStatement',
          'technologies',
          'features',
          'stepTexts',
          'estimatedTime',
          'expectedOutcome',
          'githubChecklist',
          'portfolioTips',
        ],
      };

      const prompt = `Generate a practical, portfolio-worthy ${difficulty} level project idea for a ${profile.educationLevel} student aiming to become a "${careerGoal}" using "${techStack}". Study availability: ${profile.studyHoursPerDay} hrs/day.`;

      const res = await callGeminiAPI(
        prompt,
        'You are CareerOS Project Architect. Create concrete, realistic student project blueprints with clear development steps and GitHub repository advice.',
        schema
      );

      const newProject: ProjectBlueprint = {
        id: `proj-${Date.now()}`,
        title: res.title,
        description: res.description,
        problemStatement: res.problemStatement,
        technologies: res.technologies || [techStack],
        features: res.features || [],
        steps: (res.stepTexts || ['Set up repository', 'Implement core logic', 'Test & document']).map(
          (txt: string, i: number) => ({
            id: `st-${Date.now()}-${i}`,
            text: txt,
            done: false,
          })
        ),
        estimatedTime: res.estimatedTime || '2 Weeks',
        expectedOutcome: res.expectedOutcome || 'Working GitHub project',
        difficulty,
        githubChecklist: res.githubChecklist || ['Add README.md', 'Add .gitignore'],
        portfolioTips: res.portfolioTips || 'Demo your project in a 60-second screen recording.',
        saved: true,
      };

      onUpdateProjects([newProject, ...projects]);
      showToast(`Generated "${newProject.title}" blueprint!`);
    } catch (err) {
      console.warn('Project generation fallback:', err);
      showToast('Could not connect to Gemini API right now. Try again shortly.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const toggleStep = (projId: string, stepId: string) => {
    const updated = projects.map((p) =>
      p.id === projId
        ? {
            ...p,
            steps: p.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)),
          }
        : p
    );
    onUpdateProjects(updated);
  };

  return (
    <div className="space-y-6">
      {/* Generator Form */}
      <form
        onSubmit={handleGenerateProject}
        className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-indigo-950/70 to-purple-950/60 border border-indigo-400/25 backdrop-blur-xl space-y-5"
      >
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Code2 className="w-5 h-5 text-indigo-300" />
            AI Project Blueprint Generator
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Generate structured, resume-ready projects tailored to your skill level and target career.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Career Goal</label>
            <input
              type="text"
              value={careerGoal}
              onChange={(e) => setCareerGoal(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Preferred Technologies</label>
            <input
              type="text"
              value={techStack}
              onChange={(e) => setTechStack(e.target.value)}
              placeholder="e.g., Python, React, PyTorch, SQL"
              className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Difficulty Level</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0D1330] border border-white/15 text-sm text-white"
            >
              <option value="Beginner">Beginner (Foundational)</option>
              <option value="Intermediate">Intermediate (Applied)</option>
              <option value="Advanced">Advanced (Capstone)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-xl disabled:opacity-50"
          >
            {generating ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Designing Project Architecture...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Generate Project Blueprint with AI
              </>
            )}
          </button>
        </div>
      </form>

      {/* Saved / Generated Project Blueprints */}
      <div className="space-y-5">
        <h3 className="text-lg font-bold text-white">Your Project Blueprints & Build Tracker ({projects.length})</h3>
        {projects.map((proj) => {
          const doneCount = proj.steps.filter((s) => s.done).length;
          const pct = proj.steps.length ? Math.round((doneCount / proj.steps.length) * 100) : 0;

          return (
            <div
              key={proj.id}
              className="p-6 sm:p-7 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200">
                      {proj.difficulty}
                    </span>
                    <span className="text-xs text-slate-400">• Est. {proj.estimatedTime}</span>
                  </div>
                  <h4 className="text-xl font-bold text-white">{proj.title}</h4>
                  <p className="text-sm text-slate-300 mt-1.5">{proj.description}</p>
                </div>

                <div className="shrink-0 p-3.5 rounded-2xl bg-[#0B1026] border border-white/10 min-w-[160px]">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Build Progress</span>
                    <span className="font-bold text-emerald-300">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                    <span className="font-bold text-indigo-300 block mb-1">Problem Statement</span>
                    <p className="text-slate-300 leading-relaxed">{proj.problemStatement}</p>
                  </div>
                  <div>
                    <span className="font-bold text-slate-400 block mb-1.5">Technologies</span>
                    <div className="flex flex-wrap gap-1.5">
                      {proj.technologies.map((t) => (
                        <span key={t} className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-200">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Interactive Step-by-Step Plan */}
                <div className="p-4 rounded-2xl bg-[#0B1026]/80 border border-white/10 space-y-2.5">
                  <span className="font-bold text-white block">Step-by-Step Development Plan</span>
                  {proj.steps.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStep(proj.id, st.id)}
                      className="w-full flex items-start gap-2.5 text-left p-2 rounded-xl hover:bg-white/5 transition"
                    >
                      {st.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className={st.done ? 'line-through text-slate-500' : 'text-slate-200'}>
                        {st.text}
                      </span>
                    </button>
                  ))}
                </div>

                {/* GitHub & Portfolio Guidance */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div>
                    <span className="font-bold text-purple-300 flex items-center gap-1.5 mb-1.5">
                      <FolderGit2 className="w-4 h-4" /> GitHub Repository Checklist
                    </span>
                    <ul className="space-y-1 text-slate-300 list-disc pl-4">
                      {proj.githubChecklist.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-2 border-t border-white/10">
                    <span className="font-bold text-emerald-300 block mb-1">Expected Outcome & Portfolio Tip</span>
                    <p className="text-slate-300">{proj.expectedOutcome}</p>
                    <p className="text-slate-400 mt-1 italic">{proj.portfolioTips}</p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE H: OPPORTUNITIES HUB
// ============================================================================

function OpportunitiesHubView({
  profile,
  bookmarks,
  applications,
  onToggleBookmark,
  onUpdateApplication,
}: {
  profile: StudentProfile;
  bookmarks: string[];
  applications: Record<string, 'Saved' | 'Applied' | 'Interviewing' | 'Selected'>;
  onToggleBookmark: (id: string) => void;
  onUpdateApplication: (id: string, status: 'Saved' | 'Applied' | 'Interviewing' | 'Selected') => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);

  const filteredOpps = OPPORTUNITIES_DATA.filter((opp) => {
    if (onlyBookmarked && !bookmarks.includes(opp.id)) return false;
    if (category !== 'All' && opp.category !== category) return false;
    if (modeFilter !== 'All' && opp.mode !== modeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        opp.name.toLowerCase().includes(q) ||
        opp.organization.toLowerCase().includes(q) ||
        opp.skillsRequired.some((s) => s.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Transparency & Filters Header */}
      <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Student Opportunities & Competitions Hub</h2>
            <p className="text-xs text-slate-400 mt-1">
              Verified national/global recurring student programs are linked directly to official portals; sample entries are clearly badged.
            </p>
          </div>
          <button
            onClick={() => setOnlyBookmarked(!onlyBookmarked)}
            className={`self-start inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition ${
              onlyBookmarked
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-white/5 border-white/10 text-slate-300'
            }`}
          >
            <BookmarkCheck className="w-4 h-4" />
            Bookmarked ({bookmarks.length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hackathons, skills, orgs..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs sm:text-sm text-white"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-[#0D1330] border border-white/10 text-xs sm:text-sm text-white"
          >
            <option value="All">All Categories</option>
            <option value="Hackathon">Hackathons</option>
            <option value="Buildathon">Buildathons</option>
            <option value="Ideathon">Ideathons</option>
            <option value="Coding Competition">Coding Competitions</option>
            <option value="Scholarship">Scholarships</option>
            <option value="Fellowship">Fellowships</option>
            <option value="Workshop">Workshops</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-[#0D1330] border border-white/10 text-xs sm:text-sm text-white"
          >
            <option value="All">All Modes (Online / Offline / Hybrid)</option>
            <option value="Online">Online</option>
            <option value="Offline">Offline</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>
      </div>

      {/* Opportunities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredOpps.map((opp) => {
          const isBookmarked = bookmarks.includes(opp.id);
          const appStatus = applications[opp.id];

          return (
            <div
              key={opp.id}
              className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 hover:border-indigo-400/35 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                      {opp.category}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                      {opp.mode} • {opp.cost}
                    </span>
                    {opp.isVerifiedProgram ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        <ShieldCheck className="w-3 h-3" /> Verified Official Portal
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                        Sample Demo Data
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => onToggleBookmark(opp.id)}
                    className={`p-2 rounded-xl border transition ${
                      isBookmarked
                        ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title="Bookmark opportunity"
                  >
                    {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                </div>

                <h3 className="text-lg font-bold text-white">{opp.name}</h3>
                <p className="text-xs text-purple-300 font-medium mt-0.5 mb-2">{opp.organization}</p>
                <p className="text-xs text-slate-300 leading-relaxed mb-4">{opp.description}</p>

                <div className="space-y-1.5 text-xs mb-4">
                  <p className="text-slate-400">
                    <strong className="text-slate-200">Eligibility:</strong> {opp.eligibility}
                  </p>
                  <p className="text-slate-400">
                    <strong className="text-slate-200">Timeline:</strong> {opp.deadline}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-4">
                  {opp.skillsRequired.map((s) => (
                    <span key={s} className="text-[11px] px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300">
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Status:</span>
                  <select
                    value={appStatus || ''}
                    onChange={(e) =>
                      e.target.value && onUpdateApplication(opp.id, e.target.value as any)
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0D1330] border border-white/15 text-xs text-white"
                  >
                    <option value="">Not Applied</option>
                    <option value="Saved">Saved</option>
                    <option value="Applied">Applied</option>
                    <option value="Interviewing">Shortlisted / Stage 2</option>
                    <option value="Selected">Selected</option>
                  </select>
                </div>

                <a
                  href={opp.officialLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition"
                >
                  <span>Visit Official Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE I: CONTEXTUAL AI CAREER AGENT (MAIN DIFFERENTIATOR)
// ============================================================================

function CareerAgentWorkspace({
  profile,
  roadmap,
  projects,
  weeklyPlan,
  messages,
  onUpdateMessages,
  onApproveGoalChange,
  showToast,
  compact = false,
}: {
  profile: StudentProfile;
  roadmap: RoadmapMilestone[];
  projects: ProjectBlueprint[];
  weeklyPlan: WeeklyPlan;
  messages: AgentMessage[];
  onUpdateMessages: (msgs: AgentMessage[]) => void;
  onApproveGoalChange: (newGoal: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  compact?: boolean;
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const suggestedPrompts = [
    'What should I learn today?',
    'Which skill should I improve?',
    'Suggest a project for me.',
    'Find suitable hackathons.',
    'Analyze my career progress.',
    'Create my weekly study plan.',
  ];

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || sending) return;

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    onUpdateMessages(nextMessages);
    if (!textToSend) setInput('');
    setSending(true);

    try {
      const completedStages = roadmap.filter((m) => m.completed).map((m) => m.title);
      const nextStage = roadmap.find((m) => !m.completed)?.title || 'Capstone Projects';

      const schema = {
        type: 'OBJECT',
        properties: {
          reply: { type: 'STRING' },
          reasoning: { type: 'STRING' },
          proposeGoalChange: { type: 'BOOLEAN' },
          proposedNewGoal: { type: 'STRING' },
        },
        required: ['reply', 'reasoning', 'proposeGoalChange'],
      };

      const systemContext = `You are the CareerOS AI Career Agent—a deeply contextual personal career mentor.
LIVE STUDENT CONTEXT:
- Name: ${profile.name}
- Education: ${profile.educationLevel} (${profile.stream})
- Current Career Goal: ${profile.careerAmbition}
- Daily Study Availability: ${profile.studyHoursPerDay} hours/day
- Streak: ${profile.streakDays} days
- Interests: ${profile.interests.join(', ')}
- Strengths: ${profile.strengths.join(', ')}
- Skills & Proficiency: ${profile.currentSkills.map((s) => `${s.name} (${s.level}%)`).join(', ')}
- Completed Roadmap Milestones: ${completedStages.join('; ') || 'None yet'}
- Current Active Roadmap Stage: ${nextStage}
- Active Projects: ${projects.map((p) => p.title).join('; ')}

RULES:
1. Reference the student's actual education level, daily study hours, skills, and roadmap stage in your advice.
2. Always explain WHY you recommend each action in the "reasoning" field.
3. If the student asks to switch their career goal (e.g. "I want to switch to Cybersecurity" or "Change my goal to Data Scientist"), set proposeGoalChange=true and put the new career title in proposedNewGoal so the UI asks for explicit student approval first.`;

      const result = await callGeminiAPI(query, systemContext, schema);

      const assistantMsg: AgentMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
        reasoning: result.reasoning,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        pendingGoalChange:
          result.proposeGoalChange && result.proposedNewGoal
            ? {
                newGoal: result.proposedNewGoal,
                reason: result.reasoning,
                status: 'pending',
              }
            : undefined,
      };

      onUpdateMessages([...nextMessages, assistantMsg]);
    } catch (err) {
      // Intelligent fallback grounded in student profile
      const nextMilestone = roadmap.find((m) => !m.completed);
      const lowestSkill = [...profile.currentSkills].sort((a, b) => a.level - b.level)[0];
      const fallbackMsg: AgentMessage = {
        id: `ai-fb-${Date.now()}`,
        role: 'assistant',
        content: `Based on your ${profile.educationLevel} profile and ${profile.studyHoursPerDay}-hour daily schedule toward becoming an **${profile.careerAmbition}**, I recommend splitting today's session into 75 minutes on **${nextMilestone?.title || 'Python & Math fundamentals'}** and 45 minutes strengthening **${lowestSkill?.name || 'Data & Statistics'}** (currently at ${lowestSkill?.level || 25}%).`,
        reasoning: `Selected because ${nextMilestone?.title || 'Stage 3'} is your next uncompleted roadmap milestone and ${lowestSkill?.name || 'Data'} is your highest-leverage skill gap.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      onUpdateMessages([...nextMessages, fallbackMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleGoalApprovalDecision = (msgId: string, decision: 'approved' | 'rejected') => {
    const updated = messages.map((m) => {
      if (m.id === msgId && m.pendingGoalChange) {
        if (decision === 'approved') {
          onApproveGoalChange(m.pendingGoalChange.newGoal);
        } else {
          showToast('Career goal change declined. Keeping your current goal.', 'info');
        }
        return {
          ...m,
          pendingGoalChange: { ...m.pendingGoalChange, status: decision },
        };
      }
      return m;
    });
    onUpdateMessages(updated);
  };

  return (
    <div className="h-full flex flex-col rounded-3xl bg-white/[0.03] border border-white/10 backdrop-blur-xl overflow-hidden">
      {/* Context Bar */}
      {!compact && (
        <div className="px-6 py-4 border-b border-white/10 bg-[#0B1026]/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">CareerOS AI Career Agent</h2>
              <p className="text-xs text-slate-400">
                Synced with {profile.name} • {profile.educationLevel} • Goal: {profile.careerAmbition}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
            Memory & Goal Guardrails Active
          </span>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[80%] rounded-2xl p-4 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white'
                  : 'bg-[#0E1535] border border-white/10 text-slate-100'
              }`}
            >
              <p className="whitespace-pre-line">{msg.content}</p>

              {/* Explainability Footer */}
              {msg.reasoning && (
                <div className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-indigo-300 flex items-start gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    <strong>Why I recommend this:</strong> {msg.reasoning}
                  </span>
                </div>
              )}

              {/* Student Approval Card for Major Goal Changes */}
              {msg.pendingGoalChange && (
                <div className="mt-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/30 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Approval Required: Change Career Goal to “{msg.pendingGoalChange.newGoal}”?</span>
                  </div>
                  {msg.pendingGoalChange.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleGoalApprovalDecision(msg.id, 'approved')}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white"
                      >
                        Approve & Update Goal
                      </button>
                      <button
                        onClick={() => handleGoalApprovalDecision(msg.id, 'rejected')}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-slate-200"
                      >
                        Keep {profile.careerAmbition}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-emerald-300">
                      Decision recorded: {msg.pendingGoalChange.status.toUpperCase()}
                    </p>
                  )}
                </div>
              )}
            </div>
            <span className="text-[10px] text-slate-500 mt-1 px-1">{msg.timestamp}</span>
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-indigo-300 p-3 rounded-2xl bg-white/5 w-fit">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Analyzing your profile, roadmap & skill gaps...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggested Prompts */}
      <div className="px-4 py-2.5 border-t border-white/10 bg-[#080C21]/90 flex gap-2 overflow-x-auto">
        {suggestedPrompts.map((p) => (
          <button
            key={p}
            onClick={() => handleSendMessage(p)}
            disabled={sending}
            className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium bg-white/5 hover:bg-indigo-600/30 border border-white/10 hover:border-indigo-400/40 text-slate-300 hover:text-white transition"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-3.5 border-t border-white/10 bg-[#0B1026] flex items-center gap-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your AI Career Mentor anything (or ask to switch goals)..."
          className="flex-1 px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="p-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white disabled:opacity-40 transition"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// PAGE J: WEEKLY AI ACTION PLAN
// ============================================================================

function WeeklyPlanView({
  profile,
  roadmap,
  projects,
  weeklyPlan,
  onUpdateWeeklyPlan,
  showToast,
}: {
  profile: StudentProfile;
  roadmap: RoadmapMilestone[];
  projects: ProjectBlueprint[];
  weeklyPlan: WeeklyPlan;
  onUpdateWeeklyPlan: (updated: WeeklyPlan) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [generating, setGenerating] = useState(false);

  const togglePriority = (id: string) => {
    const updated: WeeklyPlan = {
      ...weeklyPlan,
      priorityActions: weeklyPlan.priorityActions.map((a) =>
        a.id === id ? { ...a, completed: !a.completed } : a
      ),
    };
    onUpdateWeeklyPlan(updated);
  };

  const toggleDaily = (day: string) => {
    const updated: WeeklyPlan = {
      ...weeklyPlan,
      dailyTargets: weeklyPlan.dailyTargets.map((d) =>
        d.day === day ? { ...d, completed: !d.completed } : d
      ),
    };
    onUpdateWeeklyPlan(updated);
  };

  const generateNextWeekPlan = async () => {
    setGenerating(true);
    try {
      const schema = {
        type: 'OBJECT',
        properties: {
          weekLabel: { type: 'STRING' },
          summary: { type: 'STRING' },
          priorityActions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                id: { type: 'STRING' },
                title: { type: 'STRING' },
                reason: { type: 'STRING' },
              },
              required: ['id', 'title', 'reason'],
            },
          },
          dailyTargets: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                day: { type: 'STRING' },
                focus: { type: 'STRING' },
                duration: { type: 'STRING' },
              },
              required: ['day', 'focus', 'duration'],
            },
          },
          projectTaskTitle: { type: 'STRING' },
          projectTaskDeliverable: { type: 'STRING' },
          achievementGoal: { type: 'STRING' },
        },
        required: [
          'weekLabel',
          'summary',
          'priorityActions',
          'dailyTargets',
          'projectTaskTitle',
          'projectTaskDeliverable',
          'achievementGoal',
        ],
      };

      const nextStage = roadmap.find((m) => !m.completed)?.title || 'Applied AI Projects';
      const prompt = `Generate a personalized 7-day Weekly AI Action Plan for ${profile.name} (${profile.educationLevel}, Goal: ${profile.careerAmbition}, Study Time: ${profile.studyHoursPerDay} hrs/day). Current focus stage: ${nextStage}. Active project: ${projects[0]?.title || 'Starter AI Project'}. Include 3 priority actions and Monday-Sunday daily targets.`;

      const res = await callGeminiAPI(
        prompt,
        'You are CareerOS Weekly Planner. Build realistic, high-momentum weekly plans tailored to the student’s daily study hours.',
        schema
      );

      const nextPlan: WeeklyPlan = {
        ...weeklyPlan,
        weekLabel: res.weekLabel || 'Next Week • AI Action Sprint',
        summary: res.summary,
        priorityActions: (res.priorityActions || []).slice(0, 3).map((p: any, i: number) => ({
          id: p.id || `pa-new-${i}`,
          title: p.title,
          reason: p.reason,
          completed: false,
        })),
        dailyTargets: (res.dailyTargets || []).map((d: any) => ({
          day: d.day,
          focus: d.focus,
          duration: d.duration,
          completed: false,
        })),
        projectTask: {
          title: res.projectTaskTitle,
          deliverable: res.projectTaskDeliverable,
          completed: false,
        },
        achievementGoal: res.achievementGoal,
      };

      onUpdateWeeklyPlan(nextPlan);
      showToast('New Weekly AI Action Plan generated!');
    } catch (err) {
      showToast('Could not regenerate weekly plan right now.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-indigo-950/75 to-purple-950/65 border border-indigo-400/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
            {weeklyPlan.weekLabel}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-white">Personalized Weekly Execution Plan</h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{weeklyPlan.summary}</p>
        </div>

        <button
          onClick={generateNextWeekPlan}
          disabled={generating}
          className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xl disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'Synthesizing Plan...' : 'Generate New Weekly Plan with AI'}
        </button>
      </div>

      {/* Top 3 Priority Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {weeklyPlan.priorityActions.map((pa, idx) => (
          <button
            key={pa.id}
            type="button"
            onClick={() => togglePriority(pa.id)}
            className={`p-5 rounded-3xl border text-left transition ${
              pa.completed
                ? 'bg-emerald-950/25 border-emerald-500/35'
                : 'bg-white/[0.04] border-white/10 hover:border-indigo-400/40'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold text-indigo-300">PRIORITY #{idx + 1}</span>
              {pa.completed ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <Circle className="w-5 h-5 text-slate-500" />
              )}
            </div>
            <h3 className={`text-sm font-bold mb-1.5 ${pa.completed ? 'line-through text-slate-400' : 'text-white'}`}>
              {pa.title}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">{pa.reason}</p>
          </button>
        ))}
      </div>

      {/* Daily Targets + Project Deliverable */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-3">
          <h3 className="text-base font-bold text-white mb-2">
            Daily Learning Targets ({profile.studyHoursPerDay} hrs/day schedule)
          </h3>
          {weeklyPlan.dailyTargets.map((dt) => (
            <button
              key={dt.day}
              type="button"
              onClick={() => toggleDaily(dt.day)}
              className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0B1026]/80 border border-white/10 hover:border-indigo-400/30 transition text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {dt.completed ? (
                  <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-xs font-bold text-indigo-300 w-20 shrink-0">{dt.day}</span>
                <span className={`text-xs sm:text-sm truncate ${dt.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                  {dt.focus}
                </span>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/5 text-slate-300 shrink-0">
                {dt.duration}
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-5">
          {/* Project Sprint Task */}
          <div className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-xl space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
              Weekly Project Deliverable
            </span>
            <h4 className="text-base font-bold text-white">{weeklyPlan.projectTask.title}</h4>
            <p className="text-xs text-slate-300 leading-relaxed">{weeklyPlan.projectTask.deliverable}</p>
            <button
              onClick={() =>
                onUpdateWeeklyPlan({
                  ...weeklyPlan,
                  projectTask: { ...weeklyPlan.projectTask, completed: !weeklyPlan.projectTask.completed },
                })
              }
              className={`w-full py-2.5 rounded-xl text-xs font-bold transition ${
                weeklyPlan.projectTask.completed
                  ? 'bg-emerald-600/30 border border-emerald-400/40 text-emerald-200'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {weeklyPlan.projectTask.completed ? 'Deliverable Completed ✓' : 'Mark Deliverable Complete'}
            </button>
          </div>

          {/* Weekly Achievement Goal */}
          <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-950/40 to-indigo-950/40 border border-emerald-400/25 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Award className="w-4 h-4" /> Weekly Achievement Milestone
            </span>
            <p className="text-sm font-semibold text-white leading-relaxed">{weeklyPlan.achievementGoal}</p>
          </div>
        </div>
      </div>
    </div>
  );
}