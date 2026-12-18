// Search locally so even an accidental street address never reaches the directory.
export async function loadFrenchCities(signal: AbortSignal) {
  const response = await fetch(
    'https://geo.api.gouv.fr/communes?fields=nom,codeDepartement,codesPostaux&format=json',
    {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
    },
  )
  if (!response.ok) throw new Error('City directory unavailable')
  const cities: unknown = await response.json()
  if (!Array.isArray(cities) || !cities.length) throw new Error('Empty city directory')
  return cities.map((city) => {
    if (
      typeof city?.nom !== 'string' ||
      !city.nom.trim() ||
      typeof city.codeDepartement !== 'string' ||
      !/^(?:\d{2,3}|2[AB])$/.test(city.codeDepartement) ||
      !Array.isArray(city.codesPostaux) ||
      !city.codesPostaux.every((code: unknown) => typeof code === 'string' && /^\d{5}$/.test(code))
    ) {
      throw new Error('Invalid city')
    }
    const label = city.nom + ' (' + city.codeDepartement + ')'
    // A postcode narrows the search but never the saved area within a city.
    const name = citySearchKey(city.nom)
    return {
      label,
      name,
      search: [name, city.codeDepartement.toLowerCase(), ...city.codesPostaux].join(' '),
    }
  })
}

export function citySearchKey(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/[-'’()\s]+/g, ' ')
    .trim()
}
