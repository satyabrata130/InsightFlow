import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

const OWNER_ADMIN_EMAIL = 'beherapuspanjali421@gmail.com';

export async function getOrCreateFirebaseUser(uid: string, email: string, name?: string) {
  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existingByUid.length > 0) {
      return existingByUid[0];
    }

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (existingByEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({
          uid,
          name: name || existingByEmail[0].name,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const allUsers = await db.select({ id: users.id }).from(users).limit(1);
    const isInitialAdmin =
      allUsers.length === 0 ||
      email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();

    const displayName =
      name && name.trim().length > 0 ? name.trim() : email.split('@')[0];

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: email.toLowerCase(),
        name: displayName,
        role: isInitialAdmin ? 'admin' : 'user',
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          uid,
          name: displayName,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateFirebaseUser:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}
