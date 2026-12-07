import 'dotenv/config';
import mongoose from 'mongoose';
import { app } from './app.js';

const port = Number(process.env.PORT ?? 4000);
const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/invoice_app';

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  console.log('Connected to MongoDB');
  app.listen(port, '0.0.0.0', (error) => {
    if (error) throw error;
    console.log(`API running on http://localhost:${port}`);
  });
} catch (error) {
  console.error('Could not start the server. Is MongoDB running?', error);
  process.exit(1);
}
