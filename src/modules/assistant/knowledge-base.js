const knowledgeBase = [
  {
    id: "privacy",
    patterns: [/\b(passwords?|session secrets?|api keys?|private data|private information|other users?|someone else's)\b/i],
    responses: {
      student: "I can't access or disclose passwords, session secrets, or another member's private information. For account access, sign in with your own credentials or contact a DMCE administrator.",
      alumni: "I can't access or disclose passwords, session secrets, or another member's private information. For account access, sign in with your own credentials or contact a DMCE administrator."
    },
    links: []
  },
  {
    id: "application-status",
    patterns: [/\b(application status|my applications|track.*application|shortlisted|under review|selected|not selected)\b/i],
    responses: {
      student: "Open My Applications from your dashboard to review each application. Statuses are Under Review, Shortlisted, Selected, or Not Selected. The listing owner updates the status.",
      alumni: "Open Manage Opportunities, choose one of your listings, and review its applicants. You can update an applicant's status to Under Review, Shortlisted, Selected, or Not Selected."
    },
    links: {
      student: [{ label: "My Applications", href: "/my-applications.html" }],
      alumni: [{ label: "Manage Opportunities", href: "/manage-jobs.html" }]
    }
  },
  {
    id: "mentorship-status",
    patterns: [/\b(mentorship status|request status|pending|accepted|rejected|completed|mentorship request)\b/i],
    responses: {
      student: "A pending request is awaiting the alumnus's response. Accepted means the alumnus agreed to connect; rejected means they declined. You can review your request history from My Requests.",
      alumni: "Pending requests are awaiting your response. Accept or reject them from Manage Mentorship. Accepted connections remain available in your mentorship area."
    },
    links: {
      student: [{ label: "My Mentorship Requests", href: "/my-mentorship.html" }],
      alumni: [{ label: "Manage Mentorship", href: "/manage-mentorship.html" }]
    }
  },
  {
    id: "opportunities",
    patterns: [/\b(job|jobs|internship|internships|opportunit(y|ies)|openings?)\b/i],
    responses: {
      student: "Browse current jobs and internships shared by the DMCE community. Search by title, company, or skills, then refine by location and opportunity type.",
      alumni: "Share an opening with DMCE students from Manage Opportunities. You can publish, edit, or remove your listings and review applicants."
    },
    links: {
      student: [{ label: "Explore Opportunities", href: "/jobs.html" }],
      alumni: [{ label: "Manage Opportunities", href: "/manage-jobs.html" }]
    }
  },
  {
    id: "mentors",
    patterns: [/\b(mentor|mentors|mentorship|alumni connection|alumni network)\b/i],
    responses: {
      student: "Explore public alumni profiles, compare their experience and skills, and send a personalized mentorship request. A pending or accepted request cannot be duplicated.",
      alumni: "Review student requests and manage your accepted connections from the Mentorship area of your dashboard."
    },
    links: {
      student: [
        { label: "Discover Mentors", href: "/discover-mentors.html" },
        { label: "Find My Mentor", href: "/career-mentor.html" }
      ],
      alumni: [{ label: "Manage Mentorship", href: "/manage-mentorship.html" }]
    }
  },
  {
    id: "platform-navigation",
    patterns: [/\b(how do i|how can i|where do i|navigate|use dmce|platform|profile|dashboard)\b/i],
    responses: {
      student: "Your dashboard links to your profile, opportunities, applications, mentor discovery, and mentorship requests. Use Find My Mentor to compare public alumni profiles against your career preferences.",
      alumni: "Your dashboard links to profile management, opportunity publishing, applicant review, and mentorship requests. Keep your public profile current so students can understand your experience."
    },
    links: {
      student: [
        { label: "Student Dashboard", href: "/dashboards/student.html" },
        { label: "Find My Mentor", href: "/career-mentor.html" }
      ],
      alumni: [
        { label: "Alumni Dashboard", href: "/dashboards/alumni.html" },
        { label: "Manage Opportunities", href: "/manage-jobs.html" }
      ]
    }
  },
  {
    id: "career-guidance",
    patterns: [/\b(career|resume|cv|interview|portfolio|skills|prepare|preparation|job search)\b/i],
    responses: {
      student: "For your next career step, tailor your resume to each role, keep a small portfolio of projects you can explain, and practice describing your decisions and results. Use the DMCE opportunity listings to focus your preparation on real openings.",
      alumni: "When sharing career guidance, make it actionable: explain the skills and decisions relevant to your role, suggest a practical next step, and point students to opportunities that fit their goals."
    },
    links: {
      student: [{ label: "Explore Opportunities", href: "/jobs.html" }],
      alumni: [{ label: "Manage Mentorship", href: "/manage-mentorship.html" }]
    }
  }
];

module.exports = knowledgeBase;
