// Today's weather (Open-Meteo, no key needed) and what to wear in it. Temperatures in °F, wind in mph.

export const forecastUrl = ({ lat, lon }) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=1`;
export const searchUrl = (name) => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5`;

export function skyName(code) {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}

export function parseForecast(json) {
  const c = json?.current, d = json?.daily;
  if (!c || !d) throw new Error('The weather service sent something unexpected.');
  const n = (v) => Math.round(Number(v) || 0);
  return {
    temp: n(c.temperature_2m), feels: n(c.apparent_temperature), code: n(c.weather_code), dayCode: n(d.weather_code?.[0]),
    wind: n(c.wind_speed_10m), high: n(d.temperature_2m_max?.[0]), low: n(d.temperature_2m_min?.[0]),
    rain: n(d.precipitation_probability_max?.[0]), uv: n(d.uv_index_max?.[0]),
  };
}

// What to put on to go out now: the main outfit first, then anything to bring.
export function outfit(w) {
  const f = w.feels;
  const wear = f >= 80 ? 'T-shirt and shorts'
    : f >= 68 ? 'T-shirt with light trousers or shorts'
      : f >= 55 ? 'Long sleeves or a light jacket'
        : f >= 40 ? 'Warm jacket and long trousers'
          : f >= 25 ? 'Heavy coat, layers and a beanie'
            : 'Insulated coat, hat, gloves and a base layer';
  const extra = [];
  const snowy = [w.code, w.dayCode].some((c) => (c >= 71 && c <= 77) || c === 85 || c === 86);
  if (snowy) extra.push('waterproof boots');
  else if (w.rain >= 40) extra.push('a rain shell or umbrella');
  if (w.wind >= 18) extra.push('something windproof');
  if (w.uv >= 6) extra.push('sunscreen');
  if (w.high - w.low >= 18 && f >= 25) extra.push('a spare layer for the temperature swing');
  return { wear, extra };
}

export const outfitLine = (w) => {
  const { wear, extra } = outfit(w);
  return extra.length ? `${wear}. Take ${extra.join(', ')}.` : `${wear}.`;
};
