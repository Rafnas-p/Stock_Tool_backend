import mongoose from 'mongoose';

/** Build local URI from parts when MONGODB_URI is not set (no Docker required). */
/** Atlas cloud clusters must use mongodb+srv:// (not mongodb://…:27017). */
function assertAtlasUri(full) {
  if (!full.startsWith('mongodb://')) return;
  if (full.includes('.mongodb.net')) {
    throw new Error(
      'Atlas connection strings must use mongodb+srv:// (not mongodb://…:27017). ' +
        'In Atlas: Database → Connect → Drivers → copy the string that starts with mongodb+srv:// ' +
        'and paste it as MONGODB_URI in server/.env (include database name and retryWrites).'
    );
  }
}

export function resolveMongoUri() {
  const raw = process.env.MONGODB_URI;
  const full = raw?.trim().replace(/^\uFEFF/, '');
  if (full && (full.startsWith('mongodb://') || full.startsWith('mongodb+srv://'))) {
    assertAtlasUri(full);
    return full;
  }
  if (full && !full.startsWith('mongodb')) {
    throw new Error(
      'MONGODB_URI must start with mongodb:// or mongodb+srv:// (check for a space or typo before mongodb).'
    );
  }

  const host = process.env.MONGO_HOST || '127.0.0.1';
  const port = process.env.MONGO_PORT || '27017';
  const db = process.env.MONGO_DB || 'stocktool';
  const user = process.env.MONGO_USER?.trim();
  const pass = process.env.MONGO_PASSWORD;

  if (host.includes('.mongodb.net')) {
    throw new Error(
      'Do not point MONGO_HOST at an Atlas hostname. Remove MONGO_HOST/MONGO_PORT and set ' +
        'MONGODB_URI to the full Atlas string from Atlas → Connect → Drivers (mongodb+srv://…).'
    );
  }

  if (user && pass != null && pass !== '') {
    const u = encodeURIComponent(user);
    const p = encodeURIComponent(pass);
    return `mongodb://${u}:${p}@${host}:${port}/${db}`;
  }
  return `mongodb://${host}:${port}/${db}`;
}

function friendlyMongoError(err, uri) {
  const msg = err?.message || String(err);
  if (msg.includes('ENOTFOUND') || msg.includes('querySrv')) {
    return new Error(
      `MongoDB DNS/host lookup failed. Check the hostname (copy from Atlas → Connect → Drivers), ` +
        `your internet/VPN/DNS, and firewall. Original: ${msg}`
    );
  }
  if (msg.includes('whitelist') || msg.includes('IP that isn')) {
    return new Error(
      `${msg}\nAtlas → Network Access → Add IP Address → use your current IP or "Allow access from anywhere" for testing only.`
    );
  }
  const isLocal =
    uri.includes('127.0.0.1') || uri.includes('localhost') || uri.includes('::1');
  if (msg.includes('ECONNREFUSED') && isLocal) {
    const port = process.env.MONGO_PORT || '27017';
    const hasAtlasEnv = Boolean(process.env.MONGODB_URI?.trim());
    return new Error(
      `MongoDB refused connection on port ${port}. The API is using a LOCAL URI ` +
        `(mongodb://${process.env.MONGO_HOST || '127.0.0.1'}:${port}/...).\n` +
        `MongoDB Compass does NOT configure this app — add the same Atlas string to server/.env as MONGODB_URI=...\n` +
        (hasAtlasEnv
          ? '(MONGODB_URI is set but was ignored or invalid; it must start with mongodb:// or mongodb+srv://)\n'
          : '') +
        `Original: ${msg}`
    );
  }
  return err;
}

export async function connectDB() {
  const uri = resolveMongoUri();
  const usingAtlasSrv = uri.startsWith('mongodb+srv://');
  const hostBit = uri.includes('@') ? uri.split('@')[1]?.split('/')[0] : uri;
  console.log(
    usingAtlasSrv
      ? 'MongoDB: Atlas (mongodb+srv)'
      : `MongoDB: local/dev URI → ${hostBit || uri.slice(0, 48)}…`
  );
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri);
  } catch (err) {
    throw friendlyMongoError(err, uri);
  }
  console.log('MongoDB connected');
}
