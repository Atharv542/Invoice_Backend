export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Body = Record<string, unknown>;

const asObject = (v: unknown): Body =>
  typeof v === 'object' && v !== null ? (v as Body) : {};

const str = (v: unknown, max = 500): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const num = (v: unknown, label: string): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) {
    throw new HttpError(400, `${label} must be a number between 0 and 1,000,000,000`);
  }
  return n;
};

const date = (v: unknown, label: string): string => {
  const s = str(v, 10);
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw new HttpError(400, `${label} must be a real date in YYYY-MM-DD format`);
  }
  return s;
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function parseCompany(input: unknown) {
  const b = asObject(input);
  const company = {
    name: str(b.name, 120),
    phone: str(b.phone, 40),
    email: str(b.email, 120),
    address: str(b.address),
    taxId: str(b.taxId, 60),
    pan: str(b.pan, 20),
    paymentDetails: str(b.paymentDetails),
    currency: str(b.currency, 5) || '₹',
  };
  if (!company.name) throw new HttpError(400, 'Company name is required');
  if (!company.phone) throw new HttpError(400, 'Phone number is required');
  if (!company.address) throw new HttpError(400, 'Address is required');
  return company;
}

export function parseInvoice(input: unknown) {
  const b = asObject(input);
  const c = asObject(b.customer);

  const customer = {
    name: str(c.name, 120),
    phone: str(c.phone, 40),
    email: str(c.email, 120),
    address: str(c.address),
  };
  if (!customer.name) throw new HttpError(400, 'Customer name is required');

  const rawItems = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length === 0) throw new HttpError(400, 'Add at least one item');
  if (rawItems.length > 100) throw new HttpError(400, 'An invoice can have at most 100 items');

  const items = rawItems.map((raw, i) => {
    const item = asObject(raw);
    const description = str(item.description, 200);
    if (!description) throw new HttpError(400, `Item ${i + 1}: description is required`);
    const quantity = num(item.quantity, `Item ${i + 1}: quantity`);
    const price = num(item.price, `Item ${i + 1}: price`);
    if (quantity === 0) throw new HttpError(400, `Item ${i + 1}: quantity must be more than 0`);
    return { description, quantity, price, amount: round2(quantity * price) };
  });

  // Totals are always calculated here, never trusted from the app.
  const subtotal = round2(items.reduce((sum, it) => sum + it.amount, 0));
  const discount = round2(num(b.discount ?? 0, 'Discount'));
  if (discount > subtotal) throw new HttpError(400, 'Discount cannot be more than the subtotal');
  const taxRate = num(b.taxRate ?? 0, 'Tax rate');
  if (taxRate > 100) throw new HttpError(400, 'Tax rate cannot be more than 100%');
  const taxAmount = round2(((subtotal - discount) * taxRate) / 100);
  const total = round2(subtotal - discount + taxAmount);

  const d = asObject(b.details);
  const details = {
    carModel: str(d.carModel, 80),
    vehicleNo: str(d.vehicleNo, 30),
    kmsDriven: str(d.kmsDriven, 20),
    jobCardNo: str(d.jobCardNo, 40),
    serviceType: str(d.serviceType, 80),
    insuranceCo: str(d.insuranceCo, 120),
    insuranceType: str(d.insuranceType, 80),
    paymentMethod: str(d.paymentMethod, 60),
  };

  return {
    number: str(b.number, 30),
    details,
    issueDate: date(b.issueDate, 'Invoice date'),
    dueDate: str(b.dueDate) ? date(b.dueDate, 'Due date') : '',
    customer,
    items,
    subtotal,
    discount,
    taxRate,
    taxAmount,
    total,
    notes: str(b.notes, 1000),
  };
}