import { jwtVerify, SignJWT } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import connectDB from './db';
import User from '@/models/User';

const getSecretKey = () => {
  return new TextEncoder().encode(process.env.JWT_SECRET);
};

export async function signToken(user) {
  const payload = {
    userId: user._id.toString(),
    role: user.role
  };
  
  const secretKey = getSecretKey();
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secretKey);
}

export async function verifyToken(token) {
  try {
    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return payload;
  } catch (error) {
    console.error('Token verification failed:', error);
    return null;
  }
}

export async function getServerSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get('auth-token')?.value;

  if (!token) {
    return null;
  }

  const payload = await verifyToken(token);

  if (!payload) {
    return null;
  }

  return payload;
}

export async function getCurrentUser() {
  try {
    const session = await getServerSession();
    if (!session) {
      return null;
    }
    
    await connectDB();
    
    // Use userId from the JWT payload
    const userId = session.userId;
    if (!userId) {
      return null;
    }
    
    // Every field but the password, so `email` (and any new field) is included.
    // An inclusion list here cannot be combined with this exclusion.
    const user = await User.findById(userId).select('-password');
    return user;
  } catch (error) {
    return null;
  }
}

// Send a page's visitor to log in. A visitor who still carries an auth cookie here
// has a session the database no longer backs (account deleted, database reset):
// /login?session=expired lets the middleware clear that cookie. Without it, the
// middleware would see the cookie on /login and bounce them straight back.
export async function redirectToLogin() {
  const cookieStore = await cookies();
  redirect(cookieStore.get('auth-token') ? '/login?session=expired' : '/login');
}

export function isAdmin(user) {
  return user?.role === 'admin';
}

export function isNGO(user) {
  return user?.role === 'ngo';
}
