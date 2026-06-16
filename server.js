const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

app.post('/generate', async (req, res) => {
  try {
    const { originCountry, cities, duration, arrivalDate, departureDate, travelers, interests, dietary } = req.body;
    if (!originCountry || !cities || !interests) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const dest = cities.map(c => `${c.city}, ${c.country}`).join(' then ');
    const tripDuration = duration || '3';
    const dateInfo = arrivalDate && departureDate ? `Arrival: ${arrivalDate}, Departure: ${departureDate}.` : '';

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 3500,
        system: 'You are a travel planner. Respond with ONLY valid JSON. No markdown. No explanation. No code fences. Be concise.',
        messages: [{
          role: 'user',
          content: `Plan a ${tripDuration}-day trip for ${travelers} traveler(s) from ${originCountry} visiting ${dest}. ${dateInfo} Interests: ${interests.join(', ')}. Dietary: ${dietary && dietary.length ? dietary.join(', ') : 'none'}.

Rules: max 2 activities per day, max 2 meals per day, descriptions under 12 words, short addresses only.

Return JSON:
{
  "title": "trip title",
  "overview": "short overview",
  "route": "City1 to City2",
  "budget": {"totalEstimate":"$X-Y","perPersonPerDay":"$X/day","breakdown":{"accommodation":"$X","food":"$X","transport":"$X","activities":"$X","misc":"$X"},"tips":["tip1","tip2"]},
  "hotels": [{"city":"","name":"","address":"","stars":4,"pricePerNight":"","highlights":"","phone":"","website":""}],
  "visaInfo": [{"destinationCountry":"","requirement":"Visa Free OR Visa on Arrival OR eVisa OR Visa Required","duration":"","cost":"","notes":""}],
  "weather": [{"city":"","temp":"","condition":"","tip":""}],
  "transport": [{"from":"","to":"","method":"","duration":"","cost":"","tip":""}],
  "days": [{"day":1,"city":"","theme":"","activities":[{"time":"","activity":"","location":"","address":"","description":"","travelTime":"","estimatedCost":""}],"meals":[{"type":"","restaurant":"","address":"","cuisine":"","estimatedCost":""}]}],
  "tips": ["tip1","tip2","tip3"]
}`
        }]
      })
    });

    if (response.status === 429) return res.status(429).json({ error: 'Rate limited. Wait 1 minute.' });
    if (!response.ok) return res.status(response.status).json({ error: `API error: ${response.status}` });

    const data = await response.json();
    const text = data?.content?.[0]?.text?.trim();
    if (!text) return res.status(500).json({ error: 'Empty response from AI' });

    let json = null;
    try { json = JSON.parse(text); } catch(_) {}
    if (!json) {
      const clean = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
      try { json = JSON.parse(clean); } catch(_) {}
    }
    if (!json) {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) try { json = JSON.parse(m[0]); } catch(_) {}
    }
    if (!json) return res.status(500).json({ error: 'Could not parse AI response.' });
    if (!json.days || !json.days.length) return res.status(500).json({ error: 'Invalid itinerary.' });

    res.json(json);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Helix Travel Backend', timestamp: Date.now() });
});

app.get('/', (req, res) => {
  res.json({ message: 'Helix Travel Backend running ✈️' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`✈️ Helix backend on port ${PORT}`));
