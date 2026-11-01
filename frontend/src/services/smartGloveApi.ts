const API_BASE = 'http://localhost:5000/api/smart-glove';

// 1. ශිෂ්‍යයා පුහුණු වූ අකුරේ දත්ත Save කිරීම (Node.js Backend හරහා)
export async function submitGloveAttemptToBackend(payload: any) {
  const res = await fetch(`${API_BASE}/attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

// 2. හෝඩියේ අකුරු වල Progress එක Backend එකෙන් ලබාගැනීම
export async function fetchStudentProgressFromBackend(studentId: string = 'kavisa-01') {
  const res = await fetch(`${API_BASE}/progress/${studentId}`);
  return res.json();
}

// 3. අකුරකට අදාළ ගුරු Target Angles ලබාගැනීම
export async function fetchReferenceAnglesFromBackend(signId: string) {
  const res = await fetch(`${API_BASE}/reference-angles/${signId}`);
  return res.json();
}

// 4. ගුරුතුමා අලුත් කෝණයක් Save කිරීම
export async function saveReferenceAngleToBackend(payload: any) {
  const res = await fetch(`${API_BASE}/reference-angles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

// 5. Research Evaluation Report එක සඳහා දත්ත ලබාගැනීම
export async function fetchEvaluationStatsFromBackend() {
  const res = await fetch(`${API_BASE}/evaluation-stats`);
  return res.json();
}

// 6. Device එකේ Status එක ලබාගැනීම
export async function fetchGloveStatusFromBackend() {
  const res = await fetch(`${API_BASE}/status`);
  return res.json();
}