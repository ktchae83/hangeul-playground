export interface SyllableWord {
  word: string;
  emoji: string;
}

// 유아에게 친숙한 대표 낱말 매핑 (모든 낱말은 해당 음절로 시작하며 Safari 14 호환 이모지만 사용)
export const SYLLABLE_WORDS: Record<string, SyllableWord> = {
  // 1단계 (20글자 전체)
  가: { word: '가방', emoji: '🎒' },
  거: { word: '거북이', emoji: '🐢' },
  고: { word: '고래', emoji: '🐳' },
  구: { word: '구름', emoji: '☁️' },
  나: { word: '나비', emoji: '🦋' },
  너: { word: '너구리', emoji: '🦝' },
  노: { word: '노래', emoji: '🎵' },
  누: { word: '누나', emoji: '👧' },
  다: { word: '다람쥐', emoji: '🐿️' },
  더: { word: '더위', emoji: '☀️' },
  도: { word: '도넛', emoji: '🍩' },
  두: { word: '두꺼비', emoji: '🐸' },
  라: { word: '라면', emoji: '🍜' },
  러: { word: '러닝화', emoji: '👟' },
  로: { word: '로봇', emoji: '🤖' },
  루: { word: '루돌프', emoji: '🦌' },
  마: { word: '마법사', emoji: '🧙' },
  머: { word: '머핀', emoji: '🧁' },
  모: { word: '모자', emoji: '👒' },
  무: { word: '무지개', emoji: '🌈' },

  // 2단계 추가 음절
  그: { word: '그림', emoji: '🎨' },
  기: { word: '기차', emoji: '🚂' },
  느: { word: '느림보', emoji: '🐢' },
  니: { word: '니트', emoji: '🧶' },
  드: { word: '드럼', emoji: '🥁' },
  디: { word: '디저트', emoji: '🍰' },
  리: { word: '리본', emoji: '🎀' },
  미: { word: '미소', emoji: '😄' },

  바: { word: '바나나', emoji: '🍌' },
  버: { word: '버섯', emoji: '🍄' },
  보: { word: '보석', emoji: '💎' },
  부: { word: '부엉이', emoji: '🦉' },
  브: { word: '브로콜리', emoji: '🥦' },
  비: { word: '비행기', emoji: '✈️' },

  사: { word: '사과', emoji: '🍎' },
  서: { word: '서커스', emoji: '🎪' },
  소: { word: '소나무', emoji: '🌲' },
  수: { word: '수박', emoji: '🍉' },
  스: { word: '스마일', emoji: '😊' },
  시: { word: '시계', emoji: '⏰' },

  아: { word: '아이스크림', emoji: '🍦' },
  어: { word: '어항', emoji: '🐠' },
  오: { word: '오리', emoji: '🦆' },
  우: { word: '우산', emoji: '☂️' },
  으: { word: '으르렁', emoji: '🐯' },
  이: { word: '이빨', emoji: '🦷' },

  자: { word: '자동차', emoji: '🚗' },
  저: { word: '저금통', emoji: '🐷' },
  조: { word: '조개', emoji: '🐚' },
  주: { word: '주스', emoji: '🧃' },
  지: { word: '지구', emoji: '🌍' },

  하: { word: '하마', emoji: '🦛' },
  허: { word: '허수아비', emoji: '🌾' },
  호: { word: '호랑이', emoji: '🐯' },
  후: { word: '후라이팬', emoji: '🍳' },
  흐: { word: '흐림', emoji: '🌥️' },
  히: { word: '히어로', emoji: '🦸' },

  // 3단계 추가 음절
  차: { word: '차', emoji: '🚗' },
  초: { word: '초콜릿', emoji: '🍫' },
  추: { word: '추위', emoji: '⛄' },
  치: { word: '치즈', emoji: '🧀' },

  카: { word: '카메라', emoji: '📷' },
  커: { word: '커피', emoji: '☕' },
  코: { word: '코끼리', emoji: '🐘' },
  쿠: { word: '쿠키', emoji: '🍪' },
  크: { word: '크레파스', emoji: '🖍️' },
  키: { word: '키위', emoji: '🥝' },

  타: { word: '타코', emoji: '🌮' },
  터: { word: '터널', emoji: '🚇' },
  토: { word: '토끼', emoji: '🐰' },
  투: { word: '투구', emoji: '⛑️' },
  트: { word: '트럭', emoji: '🚚' },
  티: { word: '티셔츠', emoji: '👕' },

  파: { word: '파인애플', emoji: '🍍' },
  퍼: { word: '퍼즐', emoji: '🧩' },
  포: { word: '포도', emoji: '🍇' },
  푸: { word: '푸딩', emoji: '🍮' },
  프: { word: '프레첼', emoji: '🥨' },
  피: { word: '피자', emoji: '🍕' },

  야: { word: '야구', emoji: '⚾' },
  여: { word: '여우', emoji: '🦊' },
  요: { word: '요리사', emoji: '👨‍🍳' },
  유: { word: '유령', emoji: '👻' },

  겨: { word: '겨울', emoji: '❄️' },
  교: { word: '교실', emoji: '🏫' },
  냐: { word: '냐옹', emoji: '🐱' },
  벼: { word: '벼', emoji: '🌾' },
  샤: { word: '샤워', emoji: '🚿' },
  셔: { word: '셔틀콕', emoji: '🏸' },
  쇼: { word: '쇼핑', emoji: '🛍️' },
  슈: { word: '슈퍼맨', emoji: '🦸' },
  츄: { word: '츄러스', emoji: '🥨' },
  큐: { word: '큐브', emoji: '🧊' },
  튜: { word: '튜바', emoji: '🎺' },
  표: { word: '표범', emoji: '🐆' },
  혀: { word: '혀', emoji: '👅' },
  휴: { word: '휴지', emoji: '🧻' },
};

export function getSyllableWord(syllable: string): SyllableWord | null {
  return SYLLABLE_WORDS[syllable] ?? null;
}
