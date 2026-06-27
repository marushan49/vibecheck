/**
 * VibeCheck Tone Analysis Engine
 * Pure local heuristics — no API calls, instant analysis
 */

const VibeCheckEngine = (() => {
  // AFINN-style sentiment word lists
  const POSITIVE_WORDS = {
    'love': 3, 'great': 3, 'awesome': 3, 'excellent': 3, 'wonderful': 3,
    'amazing': 3, 'fantastic': 3, 'brilliant': 3, 'outstanding': 3, 'superb': 3,
    'good': 2, 'nice': 2, 'happy': 2, 'glad': 2, 'pleased': 2,
    'appreciate': 2, 'grateful': 2, 'thankful': 2, 'enjoy': 2, 'delighted': 2,
    'thanks': 2, 'thank': 2, 'helpful': 2, 'kind': 2, 'welcome': 2,
    'hope': 1, 'like': 1, 'agree': 1, 'sure': 1, 'yes': 1,
    'okay': 1, 'fine': 1, 'well': 1, 'cool': 1, 'interesting': 1,
    'excited': 3, 'thrilled': 3, 'perfect': 3, 'incredible': 3,
    'beautiful': 2, 'lovely': 2, 'terrific': 3, 'impressive': 2,
    'congratulations': 3, 'congrats': 3, 'cheers': 2, 'bravo': 3,
    'supportive': 2, 'encourage': 2, 'inspire': 2, 'celebrate': 2,
    'progress': 1, 'success': 2, 'achieve': 2, 'accomplish': 2
  };

  const NEGATIVE_WORDS = {
    'hate': -4, 'terrible': -3, 'awful': -3, 'horrible': -3, 'disgusting': -3,
    'pathetic': -3, 'stupid': -3, 'idiot': -4, 'incompetent': -3, 'useless': -3,
    'bad': -2, 'wrong': -2, 'fail': -2, 'failure': -2, 'mistake': -2,
    'disappoint': -2, 'disappointed': -2, 'frustrating': -2, 'frustrated': -2,
    'angry': -2, 'annoyed': -2, 'annoying': -2, 'upset': -2, 'unhappy': -2,
    'problem': -1, 'issue': -1, 'concern': -1, 'worry': -1, 'unfortunately': -1,
    'difficult': -1, 'hard': -1, 'complicated': -1, 'confused': -1,
    'ridiculous': -3, 'absurd': -3, 'unacceptable': -3, 'outrageous': -3,
    'never': -1, 'nothing': -1, 'nobody': -1, 'nowhere': -1,
    'worst': -3, 'worse': -2, 'poor': -2, 'lack': -1, 'lacking': -2,
    'blame': -2, 'fault': -2, 'careless': -2, 'negligent': -3,
    'rude': -3, 'disrespectful': -3, 'inappropriate': -2, 'unprofessional': -3,
    'demand': -2, 'insist': -1, 'refuse': -2, 'reject': -2
  };

  // Aggressive/power words
  const POWER_WORDS = [
    'must', 'immediately', 'now', 'demand', 'require', 'unacceptable',
    'inexcusable', 'intolerable', 'outrageous', 'ridiculous', 'obviously',
    'clearly', 'absolutely', 'certainly', 'definitely', 'always', 'never',
    'everyone', 'nobody', 'impossible', 'mandatory', 'urgent', 'critical',
    'expected', 'final', 'deadline', 'consequence', 'warning'
  ];

  // Passive-aggressive markers
  const PASSIVE_AGGRESSIVE = [
    'per my last email', 'as i mentioned', 'as previously stated',
    'going forward', 'for future reference', 'i would have thought',
    'with all due respect', 'no offense but', 'just to clarify',
    'as per our conversation', 'correct me if i\'m wrong',
    'i find it interesting', 'noted', 'fine', 'whatever',
    'if you say so', 'good for you', 'thanks for finally',
    'as i already said', 'i\'m not sure why', 'perhaps you forgot',
    'gentle reminder', 'friendly reminder', 'just a reminder',
    'not sure if you\'re aware', 'i was under the impression'
  ];

  // Hedge words (uncertainty/apologetic)
  const HEDGE_WORDS = [
    'just', 'sorry', 'maybe', 'perhaps', 'possibly', 'might',
    'kind of', 'sort of', 'i think', 'i guess', 'i suppose',
    'probably', 'hopefully', 'if that\'s okay', 'no worries if not',
    'sorry to bother', 'sorry for the trouble', 'i was wondering',
    'would it be possible', 'if you don\'t mind', 'i\'m not sure but',
    'does that make sense', 'this might be wrong', 'feel free to',
    'not a big deal', 'whenever you get a chance', 'no rush',
    'i could be wrong', 'apologies', 'apologize'
  ];

  // Professional/formal markers
  const PROFESSIONAL_MARKERS = [
    'regards', 'sincerely', 'please', 'kindly', 'respectfully',
    'pursuant', 'accordingly', 'furthermore', 'additionally',
    'attached', 'enclosed', 'reference', 'regarding', 'herein',
    'acknowledge', 'confirm', 'schedule', 'meeting', 'agenda',
    'deliverable', 'milestone', 'stakeholder', 'objective',
    'quarterly', 'annually', 'fiscal', 'compliance', 'protocol'
  ];

  // Casual/friendly markers
  const CASUAL_MARKERS = [
    'hey', 'hi', 'yo', 'sup', 'lol', 'haha', 'omg', 'btw',
    'gonna', 'wanna', 'gotta', 'kinda', 'sorta', 'tbh', 'imo',
    'ngl', 'bruh', 'dude', 'bro', 'fam', 'vibes', 'chill',
    'awesome', 'cool', 'sweet', 'lit', 'fire', 'sick', 'bet',
    '!!', '...', ':)', ':(', ':D', '<3', 'xo', 'xx'
  ];

  // Warmth indicators
  const WARM_WORDS = [
    'care', 'caring', 'love', 'appreciate', 'grateful', 'thankful',
    'wonderful', 'beautiful', 'amazing', 'friend', 'together',
    'support', 'help', 'share', 'understand', 'hope', 'wish',
    'miss', 'thinking of you', 'how are you', 'take care',
    'feel better', 'proud of', 'believe in', 'happy for'
  ];

  /**
   * Main analysis function
   * @param {string} text - The text to analyze
   * @param {object} options - Analysis options
   * @returns {object} Complete tone analysis
   */
  function analyze(text, options = {}) {
    if (!text || text.trim().length < 3) {
      return null;
    }

    const isProfessionalMode = options.professionalMode || false;
    const context = options.context || 'general'; // 'work', 'personal', 'general'
    
    const lowerText = text.toLowerCase();
    const words = lowerText.split(/\s+/).filter(w => w.length > 0);
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);

    // Core analyses
    const sentiment = analyzeSentiment(lowerText, words);
    const aggression = analyzeAggression(lowerText, words, text);
    const formality = analyzeFormality(lowerText, words);
    const confidence = analyzeConfidence(lowerText, words);
    const warmth = analyzeWarmth(lowerText, words);
    const passiveAggressive = analyzePassiveAggressive(lowerText);
    const structure = analyzeStructure(text, sentences, words);
    const flaggedWords = findFlaggedWords(text, lowerText);

    // Calculate overall vibe score (0-100, 100 = safest)
    const vibeScore = calculateVibeScore(sentiment, aggression, passiveAggressive, structure, isProfessionalMode);

    // Generate tone categories with percentages
    const tones = calculateTones(sentiment, aggression, formality, confidence, warmth, passiveAggressive);

    // Generate suggestions if needed
    const suggestions = generateSuggestions(text, flaggedWords, aggression, passiveAggressive, tones);

    return {
      vibeScore,
      vibeLevel: vibeScore >= 70 ? 'safe' : vibeScore >= 40 ? 'caution' : 'danger',
      tones,
      flaggedWords,
      suggestions,
      stats: {
        wordCount: words.length,
        sentenceCount: sentences.length,
        exclamationCount: (text.match(/!/g) || []).length,
        capsPercentage: structure.capsPercentage,
        questionRatio: structure.questionRatio
      }
    };
  }

  function analyzeSentiment(lowerText, words) {
    let score = 0;
    let positiveCount = 0;
    let negativeCount = 0;

    words.forEach(word => {
      const cleanWord = word.replace(/[^a-z]/g, '');
      if (POSITIVE_WORDS[cleanWord]) {
        score += POSITIVE_WORDS[cleanWord];
        positiveCount++;
      }
      if (NEGATIVE_WORDS[cleanWord]) {
        score += NEGATIVE_WORDS[cleanWord];
        negativeCount++;
      }
    });

    // Normalize to -1 to 1
    const normalized = words.length > 0 ? Math.max(-1, Math.min(1, score / (words.length * 0.5))) : 0;

    return {
      score,
      normalized,
      positiveCount,
      negativeCount,
      ratio: positiveCount / Math.max(1, positiveCount + negativeCount)
    };
  }

  function analyzeAggression(lowerText, words, originalText) {
    let score = 0;
    let triggers = [];

    // Power words
    POWER_WORDS.forEach(pw => {
      if (lowerText.includes(pw)) {
        score += 2;
        triggers.push(pw);
      }
    });

    // ALL CAPS words (3+ letters)
    const capsWords = originalText.match(/\b[A-Z]{3,}\b/g) || [];
    score += capsWords.length * 2;
    if (capsWords.length > 0) triggers.push(...capsWords.slice(0, 3));

    // Excessive exclamation
    const exclamations = (originalText.match(/!+/g) || []);
    const multiExcl = exclamations.filter(e => e.length > 1);
    score += multiExcl.length * 2;
    score += Math.max(0, exclamations.length - 2);

    // Demanding sentence structures
    if (/\b(you need to|you must|you have to|you should have|you better|you'd better)\b/i.test(originalText)) {
      score += 3;
    }

    // Absolute language
    if (/\b(always|never|every time|nothing|everything)\b/i.test(lowerText)) {
      score += 1;
    }

    // Normalize 0-100
    const normalized = Math.min(100, score * 8);
    
    return { score, normalized, triggers };
  }

  function analyzePassiveAggressive(lowerText) {
    let score = 0;
    let triggers = [];

    PASSIVE_AGGRESSIVE.forEach(phrase => {
      if (lowerText.includes(phrase)) {
        score += 3;
        triggers.push(phrase);
      }
    });

    // Sarcasm indicators
    if (/\b(sure|fine|great|wonderful|perfect|lovely)\b/.test(lowerText) && 
        /\b(whatever|anyway|clearly|obviously)\b/.test(lowerText)) {
      score += 2;
    }

    // Ellipsis overuse
    const ellipsis = (lowerText.match(/\.\.\./g) || []).length;
    if (ellipsis > 1) score += ellipsis;

    const normalized = Math.min(100, score * 10);
    return { score, normalized, triggers };
  }

  function analyzeFormality(lowerText, words) {
    let professionalScore = 0;
    let casualScore = 0;

    PROFESSIONAL_MARKERS.forEach(marker => {
      if (lowerText.includes(marker)) professionalScore++;
    });

    CASUAL_MARKERS.forEach(marker => {
      if (lowerText.includes(marker)) casualScore++;
    });

    // Contractions reduce formality
    const contractions = (lowerText.match(/\w+'(t|re|ve|ll|d|s|m)\b/g) || []).length;
    casualScore += contractions * 0.5;

    const total = professionalScore + casualScore;
    if (total === 0) return { professional: 50, casual: 30, friendly: 20 };

    const profPct = Math.round((professionalScore / Math.max(1, total)) * 70) + 15;
    const casPct = Math.round((casualScore / Math.max(1, total)) * 60) + 10;
    const friendlyPct = Math.max(0, 100 - profPct - casPct);

    return { 
      professional: Math.min(95, profPct), 
      casual: Math.min(80, casPct), 
      friendly: Math.min(60, friendlyPct + (casualScore > 2 ? 15 : 0))
    };
  }

  function analyzeConfidence(lowerText, words) {
    let hedgeScore = 0;
    let confidentScore = 0;

    HEDGE_WORDS.forEach(hw => {
      if (lowerText.includes(hw)) hedgeScore++;
    });

    // Confident indicators
    const confidentPhrases = ['i will', 'i can', 'i know', 'we will', 'we can', 'definitely', 'absolutely', 'certainly'];
    confidentPhrases.forEach(cp => {
      if (lowerText.includes(cp)) confidentScore++;
    });

    const total = hedgeScore + confidentScore;
    if (total === 0) return { confident: 50, uncertain: 25, apologetic: 25 };

    const uncertainPct = Math.round((hedgeScore / Math.max(1, total)) * 80);
    const confidentPct = Math.round((confidentScore / Math.max(1, total)) * 80);
    const apologeticPct = hedgeScore > 3 ? Math.min(60, hedgeScore * 12) : Math.min(30, hedgeScore * 8);

    return {
      confident: Math.min(95, confidentPct + 20),
      uncertain: Math.min(80, uncertainPct),
      apologetic: Math.min(70, apologeticPct)
    };
  }

  function analyzeWarmth(lowerText, words) {
    let warmScore = 0;
    let coldScore = 0;

    WARM_WORDS.forEach(ww => {
      if (lowerText.includes(ww)) warmScore++;
    });

    // Cold indicators
    const coldPhrases = ['accordingly', 'hereby', 'henceforth', 'pursuant', 'terminate', 'cease', 'desist'];
    coldPhrases.forEach(cp => {
      if (lowerText.includes(cp)) coldScore++;
    });

    // Very short responses are cold
    if (words.length < 5 && warmScore === 0) coldScore += 2;

    const total = warmScore + coldScore;
    const warmPct = total === 0 ? 30 : Math.min(90, Math.round((warmScore / total) * 80) + 10);
    const coldPct = total === 0 ? 20 : Math.min(80, Math.round((coldScore / total) * 70));
    const neutralPct = Math.max(10, 100 - warmPct - coldPct);

    return { warm: warmPct, cold: coldPct, neutral: neutralPct };
  }

  function analyzeStructure(text, sentences, words) {
    const questions = sentences.filter(s => s.trim().endsWith('?') || /\?/.test(s)).length;
    const questionRatio = sentences.length > 0 ? questions / sentences.length : 0;

    // CAPS percentage
    const letters = text.replace(/[^a-zA-Z]/g, '');
    const upperLetters = text.replace(/[^A-Z]/g, '');
    const capsPercentage = letters.length > 0 ? (upperLetters.length / letters.length) * 100 : 0;

    // Average sentence length
    const avgSentenceLength = words.length / Math.max(1, sentences.length);

    return {
      questionRatio,
      capsPercentage,
      avgSentenceLength,
      isShort: words.length < 10,
      isLong: words.length > 100
    };
  }

  function findFlaggedWords(originalText, lowerText) {
    const flagged = [];
    const words = originalText.split(/\s+/);
    
    words.forEach((word, index) => {
      const clean = word.toLowerCase().replace(/[^a-z']/g, '');
      
      // Negative sentiment words
      if (NEGATIVE_WORDS[clean] && NEGATIVE_WORDS[clean] <= -2) {
        flagged.push({ word, index, type: 'negative', severity: 'high', score: NEGATIVE_WORDS[clean] });
      }
      
      // Power/aggressive words
      if (POWER_WORDS.includes(clean)) {
        flagged.push({ word, index, type: 'aggressive', severity: 'medium', score: -2 });
      }

      // ALL CAPS (3+ letters)
      if (/^[A-Z]{3,}$/.test(word.replace(/[^A-Z]/g, '')) && word.length >= 3) {
        flagged.push({ word, index, type: 'caps', severity: 'medium', score: -1 });
      }
    });

    // Check passive-aggressive phrases
    PASSIVE_AGGRESSIVE.forEach(phrase => {
      const idx = lowerText.indexOf(phrase);
      if (idx !== -1) {
        flagged.push({ word: phrase, index: idx, type: 'passive-aggressive', severity: 'high', score: -3 });
      }
    });

    return flagged;
  }

  function calculateVibeScore(sentiment, aggression, passiveAggressive, structure, isProfessionalMode) {
    let score = 70; // Start neutral-positive

    // Sentiment influence
    score += sentiment.normalized * 20;

    // Aggression penalty
    score -= aggression.normalized * 0.4;

    // Passive-aggressive penalty
    score -= passiveAggressive.normalized * 0.3;

    // Caps penalty
    if (structure.capsPercentage > 30) {
      score -= (structure.capsPercentage - 30) * 0.5;
    }

    // Professional mode is stricter
    if (isProfessionalMode) {
      score -= aggression.normalized * 0.2;
      score -= passiveAggressive.normalized * 0.2;
      if (structure.capsPercentage > 10) score -= 5;
    }

    return Math.max(0, Math.min(100, Math.round(score)));
  }

  function calculateTones(sentiment, aggression, formality, confidence, warmth, passiveAggressive) {
    return {
      style: {
        professional: formality.professional,
        casual: formality.casual,
        friendly: formality.friendly
      },
      assertiveness: {
        assertive: Math.min(90, Math.max(10, 50 + aggression.normalized * 0.3)),
        aggressive: Math.min(90, aggression.normalized),
        passiveAggressive: Math.min(90, passiveAggressive.normalized)
      },
      confidence: {
        confident: confidence.confident,
        uncertain: confidence.uncertain,
        apologetic: confidence.apologetic
      },
      warmth: {
        warm: warmth.warm,
        cold: warmth.cold,
        neutral: warmth.neutral
      }
    };
  }

  function generateSuggestions(text, flaggedWords, aggression, passiveAggressive, tones) {
    const suggestions = [];

    // Aggressive tone suggestions
    if (aggression.normalized > 40) {
      suggestions.push({
        type: 'soften',
        message: 'Your message may come across as aggressive. Consider softening the tone.',
        alternatives: []
      });

      // Specific word replacements
      const replacements = {
        'must': 'could you please',
        'immediately': 'at your earliest convenience',
        'unacceptable': 'concerning',
        'demand': 'request',
        'you need to': 'it would be helpful if you could',
        'you must': 'would you be able to',
        'you should have': 'it might have helped to',
        'ridiculous': 'unexpected',
        'obviously': 'as you may know',
        'never': 'rarely',
        'always': 'often',
        'failure': 'area for improvement',
        'incompetent': 'still developing',
        'stupid': 'unclear'
      };

      aggression.triggers.forEach(trigger => {
        const lowerTrigger = trigger.toLowerCase();
        if (replacements[lowerTrigger]) {
          suggestions.push({
            type: 'replace',
            original: trigger,
            suggestion: replacements[lowerTrigger],
            message: `Consider replacing "${trigger}" with "${replacements[lowerTrigger]}"`
          });
        }
      });
    }

    // Passive-aggressive suggestions
    if (passiveAggressive.normalized > 30) {
      suggestions.push({
        type: 'rephrase',
        message: 'Some phrases may sound passive-aggressive. Try being more direct.',
        alternatives: []
      });

      const paReplacements = {
        'per my last email': 'to follow up on my previous email',
        'as i mentioned': 'building on our earlier discussion',
        'as previously stated': 'as we discussed',
        'gentle reminder': 'quick follow-up',
        'friendly reminder': 'just following up',
        'going forward': 'from now on',
        'for future reference': 'a helpful tip for next time',
        'with all due respect': '(consider removing this phrase)',
        'no offense but': '(consider rephrasing directly)',
        'correct me if i\'m wrong': 'my understanding is'
      };

      passiveAggressive.triggers.forEach(trigger => {
        if (paReplacements[trigger]) {
          suggestions.push({
            type: 'replace',
            original: trigger,
            suggestion: paReplacements[trigger],
            message: `"${trigger}" → "${paReplacements[trigger]}"`
          });
        }
      });
    }

    // Over-apologetic suggestions
    if (tones.confidence.apologetic > 50) {
      suggestions.push({
        type: 'confidence',
        message: 'Your message may sound overly apologetic. You don\'t need to apologize for communicating!',
        alternatives: [
          '"Sorry to bother you" → "I have a question"',
          '"I\'m not sure but" → "I believe"',
          '"Does that make sense?" → "Let me know if you have questions"',
          '"Sorry for the delay" → "Thanks for your patience"'
        ]
      });
    }

    // ALL CAPS warning
    const capsWords = flaggedWords.filter(f => f.type === 'caps');
    if (capsWords.length > 0) {
      suggestions.push({
        type: 'formatting',
        message: 'ALL CAPS can read as shouting. Consider using bold or italics for emphasis.',
        alternatives: []
      });
    }

    return suggestions;
  }

  // Public API
  return { analyze };
})();

// Export for use in content script
if (typeof window !== 'undefined') {
  window.VibeCheckEngine = VibeCheckEngine;
}
