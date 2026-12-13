import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users, admins } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { devOnly } from '@/lib/utils/dev-only';

// GET - Check admin status (local development only)
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;

  try {
    const adminList = await db
      .select({
        id: admins.id,
        role: admins.role,
        isActive: admins.isActive,
        email: users.email,
      })
      .from(admins)
      .leftJoin(users, eq(admins.userId, users.id));

    return NextResponse.json({
      adminCount: adminList.length,
      admins: adminList.map(a => ({ id: a.id, email: a.email, role: a.role, isActive: a.isActive })),
      jwtSecretSet: !!process.env.ADMIN_JWT_SECRET,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Seed or reset admin password (local development only)
export async function POST() {
  const blocked = devOnly();
  if (blocked) return blocked;

  // No fallback: the password only comes from the environment and is never sent back
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!password) {
    return NextResponse.json({ error: 'ADMIN_SEED_PASSWORD is not set' }, { status: 400 });
  }

  try {
    // 1. Create Alliance Shipping system account (for unclaimed packages)
    const asEmail = 'allianceshipping26@gmail.com';
    let asUser = await db.query.users.findFirst({
      where: eq(users.email, asEmail),
    });

    if (!asUser) {
      const [newAsUser] = await db
        .insert(users)
        .values({
          clerkId: `system_${Date.now()}`,
          email: asEmail,
          firstName: 'Alliance',
          lastName: 'Shipping',
          phone: '+509-0000-0000',
        })
        .returning();
      console.log('✅ Alliance Shipping system account created:', newAsUser.email);
    } else {
      console.log('✅ Alliance Shipping system account already exists');
    }

    // 2. Create/reset admin user
    const email = 'stanleywendeljoseph@gmail.com';
    const hashedPassword = await bcrypt.hash(password, 12);

    // Find user
    let user = await db.query.users.findFirst({
      where: eq(users.email, email),
    });

    if (!user) {
      const [newUser] = await db
        .insert(users)
        .values({
          clerkId: `admin_${Date.now()}`,
          email,
          firstName: 'Stanley',
          lastName: 'Joseph',
          phone: '+509 4881 26-52',
        })
        .returning();
      user = newUser;
    }

    // Check if admin exists
    const existingAdmin = await db.query.admins.findFirst({
      where: eq(admins.userId, user.id),
    });

    if (existingAdmin) {
      // Reset password
      await db
        .update(admins)
        .set({
          password: hashedPassword,
          isActive: true,
          updatedAt: new Date(),
        })
        .where(eq(admins.id, existingAdmin.id));

      return NextResponse.json({
        success: true,
        action: 'password_reset',
        message: `Password reset for ${email} to the value of ADMIN_SEED_PASSWORD.`,
      });
    }

    // Create new admin
    const [adminRecord] = await db
      .insert(admins)
      .values({
        userId: user.id,
        role: 'super_admin',
        password: hashedPassword,
        permissions: {
          users: { read: true, create: true, update: true, delete: true },
          packages: { read: true, create: true, update: true, delete: true },
          fees: { read: true, update: true },
          specialItems: { read: true, create: true, update: true, delete: true },
          announcements: { read: true, create: true, update: true, delete: true },
          analytics: { read: true },
        },
        isActive: true,
      })
      .returning();

    return NextResponse.json({
      success: true,
      action: 'created',
      message: `Super admin created for ${email} with the password from ADMIN_SEED_PASSWORD. Alliance Shipping system account: ${asEmail}`,
    });
  } catch (error: any) {
    console.error('Setup error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
