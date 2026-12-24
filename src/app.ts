import { createHash, timingSafeEqual } from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { Company, Counter, Invoice } from './models.js';
import { HttpError, parseCompany, parseInvoice } from './validate.js';

export const app = express();
app.use(cors());
app.use(express.json({ limit: '200kb' }));

const checkId = (id: unknown): string => {
  if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
    throw new HttpError(404, 'Invoice not found');
  }
  return id;
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Every route below needs the access key when API_KEY is set.
const digest = (value: string) => createHash('sha256').update(value).digest();

app.use('/api', (req, _res, next) => {
  const key = process.env.API_KEY;
  if (key && !timingSafeEqual(digest(req.get('x-api-key') ?? ''), digest(key))) {
    throw new HttpError(401, 'Wrong or missing access key');
  }
  next();
});

app.get('/api/company', async (_req, res) => {
  res.json(await Company.findOne());
});

app.put('/api/company', async (req, res) => {
  const company = await Company.findOneAndUpdate({}, parseCompany(req.body), {
    upsert: true,
    returnDocument: 'after',
  });
  res.json(company);
});

app.get('/api/invoices', async (_req, res) => {
  res.json(await Invoice.find().sort({ createdAt: -1 }));
});

app.get('/api/invoices/:id', async (req, res) => {
  const invoice = await Invoice.findById(checkId(req.params.id));
  if (!invoice) throw new HttpError(404, 'Invoice not found');
  res.json(invoice);
});

app.post('/api/invoices', async (req, res) => {
  const data = parseInvoice(req.body);
  const company = await Company.findOne().lean();
  if (!company) throw new HttpError(400, 'Save your company details before creating an invoice');

  // Old app versions send no number, so generate a free one for them.
  let number = data.number;
  while (!number) {
    const counter = await Counter.findOneAndUpdate(
      { _id: 'invoice' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    const next = `INV-${String(counter!.seq).padStart(4, '0')}`;
    if (!(await Invoice.exists({ number: next }))) number = next;
  }

  const { name, phone, email, address, taxId, pan, paymentDetails, currency } = company;
  try {
    const invoice = await Invoice.create({
      ...data,
      number,
      company: { name, phone, email, address, taxId, pan, paymentDetails, currency },
    });
    res.status(201).json(invoice);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new HttpError(409, `Invoice No ${number} already exists`);
    }
    throw error;
  }
});

app.patch('/api/invoices/:id/status', async (req, res) => {
  const status = req.body?.status;
  if (status !== 'paid' && status !== 'unpaid') {
    throw new HttpError(400, 'Status must be "paid" or "unpaid"');
  }
  const invoice = await Invoice.findByIdAndUpdate(
    checkId(req.params.id),
    { status },
    { returnDocument: 'after' },
  );
  if (!invoice) throw new HttpError(404, 'Invoice not found');
  res.json(invoice);
});

app.delete('/api/invoices/:id', async (req, res) => {
  const invoice = await Invoice.findByIdAndDelete(checkId(req.params.id));
  if (!invoice) throw new HttpError(404, 'Invoice not found');
  res.status(204).end();
});

app.use((_req, res) => {
  res.status(404).json({ message: 'Not found' });
});

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? 'Server error' : err.message });
});