import mongoose from 'mongoose';
import dns from 'node:dns';

try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Ignore if unsupported
}

const connectDB = async () => {
  if (mongoose.connection.readyState >= 1) {
    return mongoose.connection;
  }
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/eventos';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`⚠️ Primary MongoDB connection attempt failed: ${error.message}`);

    // If SRV lookup failed or timed out, construct direct shard URI dynamically from process.env.MONGODB_URI
    if (uri.startsWith('mongodb+srv://') && uri.includes('@cluster0.')) {
      const authPart = uri.slice('mongodb+srv://'.length, uri.indexOf('@cluster0.'));
      const directUri = `mongodb://${authPart}@cluster0-shard-00-00.ajvopga.mongodb.net:27017,cluster0-shard-00-01.ajvopga.mongodb.net:27017,cluster0-shard-00-02.ajvopga.mongodb.net:27017/eventos?ssl=true&replicaSet=atlas-ajvopga-shard-0&authSource=admin&retryWrites=true&w=majority`;
      console.log('🔄 Attempting direct MongoDB Atlas shard connection (bypassing SRV DNS)...');
      try {
        const conn = await mongoose.connect(directUri, {
          serverSelectionTimeoutMS: 10000,
        });
        console.log(`✅ MongoDB Connected via direct replica set: ${conn.connection.host}`);
        return conn;
      } catch (fallbackErr) {
        console.error(`❌ Direct fallback connection error: ${fallbackErr.message}`);
      }
    }

    console.error(`❌ MongoDB fatal connection error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;
