import React, { createContext, useContext, useEffect, useState } from 'react';

interface ConfigContextType {
  mapsKey: string;
  isConfigReady: boolean;
  apiAvailable: boolean | null;
  refreshConfig: () => Promise<void>;
}

const getBuildTimeMapsKey = () => {
  try {
    return typeof process !== 'undefined' ? (process.env.GOOGLE_MAPS_PLATFORM_KEY || '') : '';
  } catch {
    return '';
  }
};

const ConfigContext = createContext<ConfigContextType>({
  mapsKey: '',
  isConfigReady: false,
  apiAvailable: null,
  refreshConfig: async () => {},
});

export const ConfigProvider = ({ children }: { children: React.ReactNode }) => {
  const [mapsKey, setMapsKey] = useState<string>(getBuildTimeMapsKey);
  const [isConfigReady, setIsConfigReady] = useState(false);
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);

  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/auth/status');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        setApiAvailable(true);
        if (data.config?.mapsKey) {
          setMapsKey(data.config.mapsKey);
        } else {
          setMapsKey(getBuildTimeMapsKey());
        }
      } else {
        setApiAvailable(false);
        setMapsKey((prev) => prev || getBuildTimeMapsKey());
      }
    } catch (err) {
      console.error('Error fetching system config:', err);
      setApiAvailable(false);
      setMapsKey((prev) => prev || getBuildTimeMapsKey());
    } finally {
      setIsConfigReady(true);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  return (
    <ConfigContext.Provider value={{ mapsKey, isConfigReady, apiAvailable, refreshConfig: fetchConfig }}>
      {children}
    </ConfigContext.Provider>
  );
};

export const useConfig = () => useContext(ConfigContext);
