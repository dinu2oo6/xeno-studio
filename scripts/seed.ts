import 'dotenv/config';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { faker } from '@faker-js/faker/locale/en_IN';

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore();

const INDIAN_CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad', 'Jaipur', 'Surat'];
const TAGS = ['ethnic', 'western', 'premium', 'casual', 'accessories', 'footwear', 'kids', 'festive'];
const CHANNELS = ['WhatsApp', 'SMS', 'Email'];

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function daysSince(date: Date): number {
  return Math.floor((Date.now() - date.getTime()) / 86400000);
}

async function seed() {
  console.log('🌱 Seeding Vibe & Co. customer data...');

  const CUSTOMER_COUNT = 1000;
  const ORDER_COUNT = 5000;
  const NOW = new Date();

  // Generate customers
  const customers: { id: string; name: string; phone: string; email: string; city: string; gender: string; tags: string[]; createdAt: Date }[] = [];

  for (let i = 0; i < CUSTOMER_COUNT; i++) {
    const gender = Math.random() > 0.45 ? 'Female' : 'Male';
    const firstName = gender === 'Female' ? faker.person.firstName('female') : faker.person.firstName('male');
    const lastName = faker.person.lastName();
    customers.push({
      id: faker.string.uuid(),
      name: `${firstName} ${lastName}`,
      phone: `+91${faker.string.numeric(10)}`,
      email: faker.internet.email({ firstName, lastName }).toLowerCase(),
      city: randomFrom(INDIAN_CITIES),
      gender,
      tags: faker.helpers.arrayElements(TAGS, faker.number.int({ min: 1, max: 3 })),
      createdAt: faker.date.between({ from: new Date('2023-01-01'), to: new Date('2024-12-01') }),
    });
  }

  // Generate orders
  type Order = { id: string; customerId: string; amount: number; items: { name: string; qty: number; price: number }[]; status: string; createdAt: Date };
  const orders: Order[] = [];
  const ITEMS = [
    'Floral Kurta Set', 'Silk Saree', 'Denim Jacket', 'Cotton Tee', 'Palazzo Pants',
    'Embroidered Dupatta', 'Linen Shirt', 'Ethnic Skirt', 'Leather Belt', 'Canvas Sneakers',
    'Festive Lehenga', 'Casual Shorts', 'Knit Sweater', 'Printed Scarf', 'Block-Print Dress',
  ];

  const customerOrderMap: Record<string, Order[]> = {};
  customers.forEach(c => customerOrderMap[c.id] = []);

  for (let i = 0; i < ORDER_COUNT; i++) {
    const customer = randomFrom(customers);
    const itemCount = faker.number.int({ min: 1, max: 4 });
    const items = Array.from({ length: itemCount }, () => {
      const price = faker.number.int({ min: 499, max: 5999 });
      return { name: randomFrom(ITEMS), qty: 1, price };
    });
    const amount = items.reduce((s, item) => s + item.price, 0);
    const order: Order = {
      id: faker.string.uuid(),
      customerId: customer.id,
      amount,
      items,
      status: Math.random() > 0.05 ? 'delivered' : 'returned',
      createdAt: faker.date.between({ from: new Date('2023-06-01'), to: NOW }),
    };
    orders.push(order);
    customerOrderMap[customer.id].push(order);
  }

  // Compute per-customer aggregates
  const customerDocs = customers.map(c => {
    const customerOrders = customerOrderMap[c.id].filter(o => o.status === 'delivered');
    const totalSpent = customerOrders.reduce((s, o) => s + o.amount, 0);
    const orderCount = customerOrders.length;
    const lastOrder = customerOrders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const lastOrderDate = lastOrder?.createdAt ?? null;
    const daysSinceLastOrder = lastOrderDate ? daysSince(lastOrderDate) : 999;
    return { ...c, totalSpent, orderCount, lastOrderDate, daysSinceLastOrder };
  });

  // Write customers in batches of 500
  console.log(`Writing ${CUSTOMER_COUNT} customers...`);
  for (let i = 0; i < customerDocs.length; i += 499) {
    const batch = db.batch();
    customerDocs.slice(i, i + 499).forEach(c => {
      const { id, ...data } = c;
      batch.set(db.collection('customers').doc(id), {
        ...data,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    await batch.commit();
    console.log(`  Customers: ${Math.min(i + 499, CUSTOMER_COUNT)}/${CUSTOMER_COUNT}`);
  }

  // Write orders in batches of 499
  console.log(`Writing ${ORDER_COUNT} orders...`);
  for (let i = 0; i < orders.length; i += 499) {
    const batch = db.batch();
    orders.slice(i, i + 499).forEach(o => {
      const { id, ...data } = o;
      batch.set(db.collection('orders').doc(id), data);
    });
    await batch.commit();
    console.log(`  Orders: ${Math.min(i + 499, ORDER_COUNT)}/${ORDER_COUNT}`);
  }

  // Seed a demo segment
  const segId = faker.string.uuid();
  await db.collection('segments').doc(segId).set({
    id: segId,
    name: 'Lapsed High-Value Customers',
    description: 'Customers who spent ₹2,000+ but haven\'t bought in 45–90 days',
    filterJson: JSON.stringify({ minTotalSpent: 2000, minDaysSinceLastOrder: 45, maxDaysSinceLastOrder: 90 }),
    customerCount: customerDocs.filter(c => c.totalSpent >= 2000 && c.daysSinceLastOrder >= 45 && c.daysSinceLastOrder <= 90).length,
    createdByAi: false,
    createdAt: FieldValue.serverTimestamp(),
  });

  // Seed the brand profile (the agent's persistent voice/memory)
  await db.collection('settings').doc('brand').set({
    voice: 'Warm, playful and confident — like a stylish friend who knows Indian fashion.',
    bannedPhrases: [],
    productContext: 'Vibe & Co. is a Direct-to-Consumer Indian fashion brand (kurtas, dresses, ethnic and fusion wear).',
  });

  console.log('✅ Seed complete!');
  console.log(`   ${CUSTOMER_COUNT} customers`);
  console.log(`   ${ORDER_COUNT} orders`);
  console.log('   1 demo segment + brand profile');
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });
