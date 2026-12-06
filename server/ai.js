import {fallback} from './narration-fallback.js';

export const aiEnabled = () => Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.ANTHROPIC_API_KEY?.trim());

function validLine(value, words) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= words * 24 &&
    !/[\n\r]/.test(value) && value.trim().split(/\s+/).length <= words;
}

export async function narrate(events, team, hinglish) {
  const offline = () => ({source:'Offline narration', lines:events.map(event => fallback(event, team.id, hinglish))});
  if (!events.length || !aiEnabled()) return offline();
  try {
    const system = 'Write one cricket recap per event, in order. Output only a JSON array of objects with ballIndex, headline (max 8 words), and narration (max 22 words). Use only supplied facts. Use we for the favorite team and they for the opposition.';
    const content = JSON.stringify({
      favoriteTeam: {id:team.id,name:team.name},
      tone: hinglish ? 'Simple English with occasional light Hinglish' : 'Simple English',
      events: events.map(({ballIndex,team,innings,text,score,wickets,target,requiredRate}) =>
        ({ballIndex,team,innings,text,score,wickets,target,requiredRate}))
    });
    const maxTokens = Math.min(8192,256+100*events.length);
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';
    const url = geminiKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
      : 'https://api.anthropic.com/v1/messages';
    const credentials = geminiKey
      ? {'x-goog-api-key':geminiKey}
      : {'x-api-key':process.env.ANTHROPIC_API_KEY.trim(),'anthropic-version':'2023-06-01'};
    const body = geminiKey ? {
      systemInstruction:{parts:[{text:system}]},
      contents:[{role:'user',parts:[{text:content}]}],
      generationConfig:{responseMimeType:'application/json',maxOutputTokens:maxTokens,thinkingConfig:{thinkingLevel:'minimal'}}
    } : {
      model:process.env.AI_MODEL || 'claude-sonnet-5-5',max_tokens:maxTokens,system,
      messages:[{role:'user',content}]
    };
    const response = await fetch(url,{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{'content-type':'application/json',...credentials},
      body:JSON.stringify(body)
    });
    if (!response.ok) return offline();
    const data = await response.json();
    const parts = geminiKey ? data.candidates?.[0]?.content?.parts ?? [] : data.content ?? [];
    const raw = parts.filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join('').trim();
    const lines = JSON.parse(raw.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
    if (!Array.isArray(lines) || lines.length !== events.length || !lines.every((line, index) =>
      line?.ballIndex === events[index].ballIndex && validLine(line.headline,8) && validLine(line.narration,22))) return offline();
    return {source:'AI narration',lines:lines.map(({ballIndex,headline,narration}) => ({ballIndex,headline,narration}))};
  } catch {
    return offline();
  }
}
