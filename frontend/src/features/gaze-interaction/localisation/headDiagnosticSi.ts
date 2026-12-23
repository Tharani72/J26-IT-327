export const HEAD_DIAGNOSTIC_SI = {
  title: 'හිස චලනය කෙටියෙන් බලමු',
  start: 'පටන් ගමු', pause: 'ටිකක් නවතිමු', resume: 'නැවත යමු', close: 'අවසන් කර වසමු',
  steps: {
    'frontal-alignment': 'මුහුණ රාමුවේ මැදට ගෙන කෙළින් බලමු',
    'neutral-reference': 'එහෙමම ටිකක් නිසලව ඉමු',
    'yaw-left': 'හිස සෙමින් ඔබේ වම් පැත්තට හරවමු',
    'return-neutral-left': 'නැවත කෙළින් බලමු',
    'yaw-right': 'හිස සෙමින් ඔබේ දකුණු පැත්තට හරවමු',
    'return-neutral-right': 'නැවත කෙළින් බලමු',
  },
  left: 'වම් පැත්තට හැරවූ බව මම දැක්කා', right: 'දකුණු පැත්තට හැරවූ බව මම දැක්කා',
  done: 'කෙටි පරීක්ෂාව අවසන්. දැන් සාරාංශය බලමු.',
} as const
