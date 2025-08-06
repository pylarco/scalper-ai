import type { OHLCV, DataFeeder } from '@/types';

const parseCSV = (csv: string): readonly OHLCV[] => {
  const lines = csv.trim().split('\n');
  const headerLine = lines[0];

  if (!headerLine) {
    throw new Error('CSV file is empty or has no header line.');
  }
  const headers = headerLine.split(',');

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

  return lines.slice(1).map(line => {
    const values = line.split(',');
    const timestamp = values[indices.timestamp];
    const open = values[indices.open];
    const high = values[indices.high];
    const low = values[indices.low];
    const close = values[indices.close];
    const volume = values[indices.volume];

    if (!timestamp || !open || !high || !low || !close || !volume) {
      // This might happen with a trailing newline or corrupted data.
      // We could throw, or just filter it out. Let's throw for now to be strict.
      throw new Error(`CSV line has missing values: ${line}`);
    }

    return Object.freeze({
      timestamp: parseInt(timestamp, 10),
      open: parseFloat(open),
      high: parseFloat(high),
      low: parseFloat(low),
      close: parseFloat(close),
      volume: parseFloat(volume),
    });
  });
};


export const loadData: DataFeeder = async (filePath) => {
  try {
    const file = Bun.file(filePath);
    const fileContent = await file.text();
    const data = parseCSV(fileContent);
    console.log(`Loaded ${data.length} data points from ${filePath}`);
    return data;
  } catch (error) {
    console.error(`Failed to load data from ${filePath}:`, error);
    throw error;
  }
};