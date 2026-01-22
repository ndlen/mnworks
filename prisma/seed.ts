import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // Create admin user
  const adminPassword = 'admin123456';
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@qlworks.local' },
    update: {},
    create: {
      fullName: 'System Administrator',
      email: 'admin@qlworks.local',
      passwordHash: hashedPassword,
      role: 'ADMIN',
      isActive: true,
    },
  });

  console.log('Admin user created:', admin);

  // Create sample regular user
  const userPassword = 'user123456';
  const hashedUserPassword = await bcrypt.hash(userPassword, 10);

  const user = await prisma.user.upsert({
    where: { email: 'user@qlworks.local' },
    update: {},
    create: {
      fullName: 'John Doe',
      email: 'user@qlworks.local',
      passwordHash: hashedUserPassword,
      role: 'USER',
      isActive: true,
    },
  });

  console.log('Regular user created:', user);

  console.log('\nDefault Credentials:');
  console.log('Admin: admin@qlworks.local / admin123456');
  console.log('User: user@qlworks.local / user123456');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
