import { app, connectDB } from './server/src/app.js';

export default async function handler(req, res) {
  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    console.error('Serverless invocation error:', err);
    return res.status(500).json({
      success: false,
      message: 'Database connection failed or internal server error',
    });
  }
}

