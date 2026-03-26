

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.1-8b-instant"; 

const tabTranscripts = {};


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  if (message.type === "TRANSCRIPT_UPDATE" && tabId) {
    if (!tabTranscripts[tabId]) {
      tabTranscripts[tabId] = { lines: [], platform: message.platform };
    }
    
    const last = tabTranscripts[tabId].lines.at(-1);
    if (last !== message.text) {
      tabTranscripts[tabId].lines.push(message.text);
    }
    sendResponse({ ok: true });
  }

  if (message.type === "GET_TRANSCRIPT") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tid = tabs[0]?.id;
      sendResponse(tabTranscripts[tid] || { lines: [], platform: "Unknown" });
    });
    return true; 
  }

  if (message.type === "CLEAR_TRANSCRIPT") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tid = tabs[0]?.id;
      if (tid) delete tabTranscripts[tid];
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === "SUMMARIZE") {
    const { transcript, apiKey, summaryType } = message;
    summarizeWithGroq(transcript, apiKey, summaryType)
      .then((summary) => sendResponse({ summary }))
      .catch((err) => sendResponse({ error: err.message }));
    return true; // async
  }
});


chrome.tabs.onRemoved.addListener((tabId) => {
  delete tabTranscripts[tabId];
});

async function summarizeWithGroq(transcript, apiKey, summaryType) {
  const prompts = {
    concise: `You are an expert meeting summarizer. Given the following meeting transcript, provide a CONCISE summary (3-5 bullet points) covering:
• Main topics discussed
• Key decisions made
• Action items assigned (with owners if mentioned)

Keep it brief and scannable.`,

    detailed: `You are an expert meeting summarizer. Given the following meeting transcript, provide a DETAILED summary including:
## Overview
A 2-3 sentence overview of the meeting.

## Key Discussion Points
List all major topics covered.

## Decisions Made
Any decisions or conclusions reached.

## Action Items
List action items with owners and deadlines if mentioned.

## Next Steps
What was agreed to happen after this meeting.`,

    action_items: `You are an expert meeting assistant. Extract ONLY the action items from this meeting transcript.
Format each as:
• [Owner if known] – Task description – [Deadline if mentioned]

If no clear action items, say "No explicit action items found."`,

    qa: `You are an expert meeting analyst. From this transcript, extract:

## Questions Asked
List all questions that were raised.

## Answers Given
List the answers or responses to those questions.

## Open Questions
List any questions that were NOT answered or remain unresolved.`
  };

  const systemPrompt = prompts[summaryType] || prompts.concise;

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      max_tokens: 1000,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Here is the meeting transcript:\n\n${transcript}\n\nPlease summarize this.` }
      ]
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || `Groq API Error ${response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "No summary generated.";
}
