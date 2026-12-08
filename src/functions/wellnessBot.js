/**
 * Non-clinical, empathetic student mental wellbeing support engine.
 * Includes crisis escalation detection, breathing exercise triggers,
 * and topic-tailored encouragement for academic, exam & campus pressure.
 */
function generateSupportiveReply(rawMessage) {
  const msg = String(rawMessage || "").trim();
  const lower = msg.toLowerCase();

  if (!msg) {
    return {
      isCrisis: false,
      triggerBreathing: false,
      reply:
        "Take your time. Share whatever is on your mind right now — exam stress, burnout, loneliness, sleep, or feeling overwhelmed — and we'll take it one small step at a time.",
      suggestedActions: [
        { label: "Start 4-4-4-4 Breathing", action: "breathe" },
        { label: "Join Wellbeing Workshop", url: "/events" },
      ],
    };
  }

  // Crisis & safety escalation first
  if (
    /(suicid|kill myself|end my life|self[- ]?harm|cut myself|don'?t want to live|no reason to live|hurt myself|hopeless forever)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: true,
      triggerBreathing: false,
      reply:
        "I'm really glad you reached out and told someone what you're carrying. You don't have to face this alone, and your life matters. Please connect right now with a trained counselor for free, confidential 24/7 support:\n\n• India Govt Tele-MANAS: Call 14416 or 1800-891-4416 (24/7 free)\n• India KIRAN Helpline: Call 1800-599-0019\n• US/Canada: Call or Text 988 | UK: NHS 111\n\nIf you are in immediate danger, please call local emergency services or tell a roommate, friend, or family member near you right now.",
      suggestedActions: [
        { label: "Tele-MANAS 14416 (Crisis)", href: "tel:14416" },
        { label: "KIRAN 1800-599-0019", href: "tel:18005990019" },
      ],
    };
  }

  // Panic, racing thoughts, acute anxiety
  if (
    /(panic|anxious|anxiety|chest tight|can'?t breathe|heart racing|shaking|scared|nervous before)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: false,
      triggerBreathing: true,
      reply:
        "Pause right where you are — your nervous system is trying hard to protect you right now, and we can gently signal safety back to it.\n\nTry the guided 4-4-4-4 Box Breathing timer right above this chat for 60 seconds, drop your shoulders down from your ears, and unclench your jaw. Notice 3 things you can see around the room.\n\nOnce your breathing slows down even 10%, tell me what triggered the wave.",
      suggestedActions: [
        { label: "Start 4-4-4-4 Breathing Timer", action: "breathe" },
      ],
    };
  }

  // Exam pressure (GRE, GMAT, GATE, CAT, UPSC, CA, NEET, USMLE, semester finals)
  if (
    /(exam|gmat|gre|cat|gate|upsc|mpsc|ca |cs |cfa|clat|neet|usmle|phd|mock test|marks|grade|backlog|fail|semester|viva)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: false,
      triggerBreathing: true,
      reply:
        "Competitive exams and semester tests can make one score feel like a verdict on your entire worth — it isn't. A single mock score only shows which topic needs lighter revision tomorrow, not what your future holds.\n\nGentle 3-Step Reset for Today:\n1. Close all open syllabus tabs except ONE 35-minute topic.\n2. Drink water and step away from the screen for 10 minutes after that block.\n3. Avoid comparing hours with peers tonight — steady sleep builds memory retention faster than panic-cramming.",
      suggestedActions: [
        { label: "Browse Structured Exam Hub", url: "/exams" },
        { label: "Start 1-Min Calm Reset", action: "breathe" },
      ],
    };
  }

  // Burnout, exhaustion, procrastination, overwhelm
  if (
    /(burnout|burnt out|tired|exhausted|sleep|insomnia|procrastinat|stuck|overwhelm|too much|freeze|unmotivat)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: false,
      triggerBreathing: false,
      reply:
        "What looks like 'laziness' is very often exhaustion and overload — your brain hitting the brakes because the mountain feels too big at once.\n\nInstead of forcing a 6-hour sprint today, shrink the win: pick ONE 15-minute micro-step (reading 2 pages, opening your notes, or taking a real guilt-free 30-minute rest). Sleep and rest aren't rewards you earn after finishing everything — they are fuel.\n\nWould you like to log a quick mood check-in or join this week's Wellbeing Peer Circle?",
      suggestedActions: [
        { label: "Wellbeing Peer Workshop", url: "/events" },
        { label: "1-Min Breathing Pause", action: "breathe" },
      ],
    };
  }

  // Loneliness, homesickness, relocation, study abroad adjustment
  if (
    /(lonely|alone|homesick|miss home|no friends|isolated|abroad|hostel|pg |new city|culture shock)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: false,
      triggerBreathing: false,
      reply:
        "Moving to a new campus, hostel, city, or country abroad can feel unexpectedly isolating even in a crowded lecture hall. Missing familiarity is completely human.\n\nLow-pressure ways to feel grounded today:\n• Send a brief voice note or text to someone from home.\n• Join a small low-stakes campus circle (Hostel/Campus Life chapter or Psychology & Wellbeing meetup) where peers share the exact same transition.\n• Take a short 15-minute walk outside in daylight if you can.",
      suggestedActions: [
        { label: "Campus & Hostel Community", url: "/communities/campus-hostel-life" },
        { label: "Study Abroad Peers", url: "/abroad" },
      ],
    };
  }

  // Career confusion / placement anxiety / imposter syndrome
  if (
    /(career|confused|lost|behind|imposter|placement|job|internship|rejected|rejection|future)/i.test(
      lower
    )
  ) {
    return {
      isCrisis: false,
      triggerBreathing: false,
      reply:
        "Rejection emails and seeing highlight reels on LinkedIn can make everyone else look years ahead while you feel stuck. Almost every senior and mentor felt lost at some stage too.\n\nRather than figuring out the next 5 years tonight, choose just ONE small direction experiment this week — or talk to an experienced human mentor (your first VishwaConnect mentorship session is 100% free).",
      suggestedActions: [
        { label: "Free 1st Mentor Session", url: "/mentors" },
        { label: "My Personalized Dashboard", url: "/dashboard" },
      ],
    };
  }

  return {
    isCrisis: false,
    triggerBreathing: false,
    reply:
      "Thank you for checking in with yourself instead of bottling it up. Whatever heavy thoughts or pressures you're carrying today, it's okay to take a breather.\n\nTry naming one gentle boundary for the next 2 hours — water, a stretch, finishing just one clear step, or messaging a friend or mentor. I'm right here if you want to talk through exam anxiety, burnout, sleep, or feeling isolated.",
    suggestedActions: [
      { label: "Start 4-4-4-4 Breathing", action: "breathe" },
      { label: "Connect With a Peer Chapter", url: "/communities" },
    ],
  };
}

module.exports = {
  generateSupportiveReply,
};
