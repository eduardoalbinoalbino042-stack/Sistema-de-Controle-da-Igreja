export interface AddressResult {
  cep: string;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
  complemento?: string;
  referencia?: string;
  lat?: number;
  lon?: number;
}

const fetchWithTimeout = async (url: string, timeoutMs = 8000): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const formatCep = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length > 5) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
};

async function geocodeAddress(query: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(url, 6000);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
      return { lat: Number(data[0].lat), lon: Number(data[0].lon) };
    }
    return null;
  } catch {
    return null;
  }
}

export async function searchByCep(cep: string): Promise<AddressResult | null> {
  const cleanCep = cep.replace(/\D/g, '');
  if (cleanCep.length !== 8) return null;

  let result: AddressResult | null = null;

  // 1) Try ViaCEP first (fast, reliable, includes complemento)
  try {
    const viaRes = await fetchWithTimeout(`https://viacep.com.br/ws/${cleanCep}/json/`, 7000);
    if (viaRes.ok) {
      const data = await viaRes.json();
      if (!data.erro) {
        result = {
          cep: formatCep(data.cep || cleanCep),
          logradouro: data.logradouro || '',
          bairro: data.bairro || '',
          localidade: data.localidade || '',
          uf: data.uf || '',
          complemento: data.complemento || '',
          referencia: 'ViaCEP Oficial',
        };
      }
    }
  } catch {
    // Fallback below
  }

  // 2) Fallback to BrasilAPI
  if (!result) {
    try {
      const brRes = await fetchWithTimeout(`https://brasilapi.com.br/api/cep/v1/${cleanCep}`, 7000);
      if (brRes.ok) {
        const data = await brRes.json();
        result = {
          cep: formatCep(data.cep || cleanCep),
          logradouro: data.street || '',
          bairro: data.neighborhood || '',
          localidade: data.city || '',
          uf: data.state || '',
          referencia: 'BrasilAPI',
        };
      }
    } catch {
      return null;
    }
  }

  if (!result) return null;

  // 3) Enrich with free OpenStreetMap coordinates (non-blocking failure)
  const fullText = [result.logradouro, result.bairro, result.localidade, result.uf, 'Brasil']
    .filter(Boolean)
    .join(', ');
  const coords = await geocodeAddress(fullText);
  if (coords) {
    result.lat = coords.lat;
    result.lon = coords.lon;
  }

  return result;
}

export async function searchByStreet(
  uf: string,
  city: string,
  street: string
): Promise<AddressResult[]> {
  const cleanUf = uf.trim().toUpperCase();
  const cleanCity = city.trim();
  const cleanStreet = street.trim();
  if (cleanUf.length !== 2 || cleanCity.length < 2 || cleanStreet.length < 2) {
    return [];
  }

  try {
    const url = `https://viacep.com.br/ws/${encodeURIComponent(cleanUf)}/${encodeURIComponent(cleanCity)}/${encodeURIComponent(cleanStreet)}/json/`;
    const res = await fetchWithTimeout(url, 9000);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data.slice(0, 20).map((item: any) => ({
      cep: formatCep(item.cep || ''),
      logradouro: item.logradouro || '',
      bairro: item.bairro || '',
      localidade: item.localidade || cleanCity,
      uf: item.uf || cleanUf,
      complemento: item.complemento || '',
      referencia: 'ViaCEP Oficial',
    }));
  } catch {
    return [];
  }
}

export async function smartSearch(query: string): Promise<AddressResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // Direct 8-digit CEP search
  const onlyDigits = trimmed.replace(/\D/g, '');
  if (onlyDigits.length === 8 && /^[\d.\-\s]+$/.test(trimmed)) {
    const res = await searchByCep(onlyDigits);
    return res ? [res] : [];
  }

  // Free OpenStreetMap Nominatim search for streets, places, and landmarks in Brazil
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=8&countrycodes=br&q=${encodeURIComponent(trimmed)}`;
    const res = await fetchWithTimeout(url, 9000);
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item: any) => {
          const addr = item.address || {};
          const logradouro =
            addr.road ||
            addr.pedestrian ||
            addr.square ||
            addr.amenity ||
            addr.building ||
            (item.display_name || '').split(',')[0] ||
            trimmed;
          const bairro = addr.suburb || addr.neighbourhood || addr.quarter || addr.district || '';
          const localidade = addr.city || addr.town || addr.village || addr.municipality || '';
          const ufCode = (addr['ISO3166-2-lvl4'] || '').replace('BR-', '') || addr.state || '';
          const cep = addr.postcode ? formatCep(addr.postcode) : 'Não informado';

          return {
            cep,
            logradouro,
            bairro,
            localidade,
            uf: ufCode,
            referencia: addr.amenity || addr.building || 'OpenStreetMap',
            lat: item.lat ? Number(item.lat) : undefined,
            lon: item.lon ? Number(item.lon) : undefined,
          };
        });
      }
    }
  } catch {
    // Return empty cleanly
  }

  return [];
}
