import type { OHLCV, DataFeeder } from '@/types';

const parseCSV = (csv: string): readonly OHLCV[] => {
  const lines = csv.trim().split('\n');
  const headerLine = lines[0];

  if (!headerLine) {
    throw new Error('CSV file is empty or has no header line.');
  }
  // Make header check case-insensitive and trim spaces
  const headers = headerLine.toLowerCase().split(',').map(h => h.trim());

  const indices = {
    timestamp: headers.indexOf('timestamp'),
    open: headers.indexOf('open'),
    high: headers.indexOf('high'),
    low: headers.indexOf('low'),
    close: headers.indexOf('close'),
    volume: headers.indexOf('volume'),
  };

  if (Object.values(indices).some(i => i === -1)) {
    throw new Error('CSV file is missing required headers (timestamp, open, high, low, close, volume)');
  }

  const dataPoints: OHLCV[] = [];
  for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue; // Skip empty lines

      const values = line.split(',');
      const timestamp = values[indices.timestamp];
      const open = values[indices.open];
      const high = values[indices.high];
      const low = values[indices.low];
      const close = values[indices.close];
      const volume = values[indices.volume];

      if (!timestamp || !open || !high || !low || !close || !volume) {
          console.warn(`Skipping malformed CSV line: ${line}`);
          continue;
      }

      dataPoints.push(Object.freeze({
          timestamp: parseInt(timestamp, 10),
          open: parseFloat(open),
          high: parseFloat(high),
          low: parseFloat(low),
          close: parseFloat(close),
          volume: parseFloat(volume),
      }));
  }
  return dataPoints;
};


export const loadData: DataFeeder = async (filePath) => {
  try {
    const file = Bun.file(filePath);
    const content = await file.text();
    if (!content) {
        throw new Error("File is empty.");
    }
    const data = parseCSV(content);
    console.log(`✅ Loaded ${data.length} data points from ${filePath}`);
    return data;
  } catch (error) {
    console.error(`❌ Failed to load or parse data from ${filePath}:`, error);
    // Re-throw to halt execution
    throw error;
  }
};