import { Schema, model } from 'mongoose';

const text = { type: String, trim: true, default: '' };
const requiredText = { type: String, trim: true, required: true };
const amount = { type: Number, required: true, min: 0 };

const companyFields = {
  name: text,
  phone: text,
  email: text,
  address: text,
  taxId: text,
  pan: text,
  paymentDetails: text,
  currency: { type: String, trim: true, default: '₹' },
};

export const Company = model('Company', new Schema(companyFields, { timestamps: true }));

const itemSchema = new Schema(
  { description: requiredText, quantity: amount, price: amount, amount },
  { _id: false },
);

const invoiceSchema = new Schema(
  {
    number: { type: String, required: true, unique: true },
    issueDate: requiredText,
    dueDate: text,
    details: {
      carModel: text,
      vehicleNo: text,
      kmsDriven: text,
      jobCardNo: text,
      serviceType: text,
      insuranceCo: text,
      insuranceType: text,
      paymentMethod: text,
    },
    // Copy of the company profile at creation time, so old invoices never change.
    company: new Schema(companyFields, { _id: false }),
    customer: {
      name: requiredText,
      phone: text,
      email: text,
      address: text,
    },
    items: [itemSchema],
    subtotal: amount,
    discount: amount,
    taxRate: amount,
    taxAmount: amount,
    total: amount,
    notes: text,
    status: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
  },
  { timestamps: true },
);

export const Invoice = model('Invoice', invoiceSchema);

// Gives each invoice a unique running number, even with simultaneous requests.
export const Counter = model(
  'Counter',
  new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }),
);