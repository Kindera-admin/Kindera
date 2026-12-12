'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Company from '@/models/Company';
import { isValidObjectId } from 'mongoose';
import { getCompanyName } from '@/lib/company';
import { cookies } from 'next/headers';
import { SignJWT } from 'jose';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

import { ngoIdFor } from '@/lib/ngoId';
async function signToken(user) {
  const secretKey = new TextEncoder().encode(process.env.JWT_SECRET);
  const payload = {
    userId: user._id.toString(),
    role: user.role
  };
  
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secretKey);
}

export async function login(formData) {
  try {
    const username = formData.get('username');
    const password = formData.get('password');
    
    await connectDB();
    
    const user = await User.findOne({ username });
    
    if (user && (await user.comparePassword(password))) {
      const effectiveStatus = user.status ?? 'pending';
      if (user.role !== 'admin' && effectiveStatus !== 'approved') {
        return { success: false, message: 'Your account is pending approval. Please contact an administrator.' };
      }

      const token = await signToken(user);
      
      // Set the auth cookie
      const cookieStore = await cookies();
      cookieStore.set({
        name: 'auth-token',
        value: token,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60, // 30 days
        path: '/'
      });
      
      return { 
        success: true, 
        user: {
          _id: user._id.toString(),
          username: user.username,
          role: user.role,
          ngoId: user.ngoId,
          companyId: user.companyId ? String(user.companyId) : null,
          companyName: await getCompanyName(user.companyId),
          name: user.name
        },
        token
      };
    } else {
      return {
        success: false, 
        message: 'Invalid username or password'
      };
    }
  } catch (error) {
    console.error(error);
    return { 
      success: false, 
      message: 'Server error', 
      error: error.message 
    };
  }
}

export async function logout() {
    const cookieStore = await cookies();
    cookieStore.set({
      name: 'auth-token',
      value: '',
      httpOnly: true,
      expires: new Date(0),
      path: '/'
    });
    
    return { success: true };
  }

export async function registerUser(formData) {
  const session = await getSession();
  if (!session) {
    return { success: false, message: 'Not authenticated' };
  }
  
  try {
    await connectDB();
    
    const user = await getCurrentUser();
    
    if (user.role !== 'admin' && user.role !== 'employee') {
      return { success: false, message: 'Unauthorized' };
    }
    
    const username = formData.get('username');
    const password = formData.get('password');
    const role = formData.get('role');
    const ngoId = formData.get('ngoId');
    const name = formData.get('name');
    const companyId = formData.get('companyId');

    if (user.role === 'employee' && role !== 'ngo') {
      return { success: false, message: 'Employees are only allowed to register NGO users' };
    }
    
    if (!username || !password || !role || !name) {
      return { success: false, message: 'All fields are required' };
    }

    if (role === 'admin') {
      return { success: false, message: 'Cannot create additional admin accounts' };
    }

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return { success: false, message: 'User already exists' };
    }
    
    const userData = {
      username,
      password,
      role,
      name,
      status: 'approved'
    };
    
    if (role === 'ngo') {
      userData.ngoId = await ngoIdFor(ngoId); // optional: generated when left blank
      userData.ngoName = name; // an NGO's organisation name is its display name
    }
    
    if (role === 'org_spoc' || role === 'org_member') {
      if (!companyId || !isValidObjectId(companyId)) {
        return { success: false, message: 'Choose the company this person belongs to' };
      }
      const company = await Company.findOne({ _id: companyId, status: 'active' }).select('_id').lean();
      if (!company) return { success: false, message: 'That company does not exist or is archived' };
      userData.companyId = company._id;
    }
    
    const newUser = await User.create(userData);
    
    revalidatePath('/admin/users');
    return { success: true, userId: newUser._id.toString() };
  } catch (error) {
    console.error(error);
    return { success: false, message: error.message };
  }
}

export async function signup(formData) {
  try {
    const name = formData.get('name');
    const username = formData.get('username');
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');
    const ngoName = (formData.get('ngoName') || '').trim();
    const employerName = (formData.get('employerName') || '').trim();
    const mobile = formData.get('mobile') || '';
    const role = formData.get('role') || 'volunteer';
    const ngoId = formData.get('ngoId') || '';
    const registrationReason = String(formData.get('registrationReason') || '').trim().slice(0, 1000);
    
    // Existing certificate fields
    const has12A = formData.get('has12A') === 'true';
    const reg12A = formData.get('reg12A') || '';
    const has80G = formData.get('has80G') === 'true';
    const reg80G = formData.get('reg80G') || '';
    const hasFCRA = formData.get('hasFCRA') === 'true';
    const regFCRA = formData.get('regFCRA') || '';

    // ── Validation ──
    if (!name || !username || !password || !confirmPassword) {
      return { success: false, message: 'All fields are required' };
    }

    // Public signup is for volunteers and NGOs. Admins register SPOCs and
    // employees against a Company; SPOCs generate their team's logins.
    if (!['volunteer', 'ngo'].includes(role)) {
      return { success: false, message: 'Invalid role selected' };
    }

    if (role === 'ngo' && !ngoName) {
      return { success: false, message: 'NGO name is required' };
    }

    if (password.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters' };
    }

    if (password !== confirmPassword) {
      return { success: false, message: 'Passwords do not match' };
    }

    await connectDB();

    const existingUser = await User.findOne({ username: username.toLowerCase().trim() });
    if (existingUser) {
      return { success: false, message: 'Username already taken' };
    }

    const userData = {
      name: name.trim(),
      username: username.toLowerCase().trim(),
      password,
      role,
      status: 'pending',
      mobile,
      registrationReason,
      has12A, reg12A,
      has80G, reg80G,
      hasFCRA, regFCRA,
    };

    if (role === 'ngo') {
      userData.ngoId = await ngoIdFor(ngoId); // optional: generated when left blank
      userData.ngoName = ngoName;
      userData.name = ngoName; // an NGO's display name is its organisation
    } else {
      userData.employerName = employerName;
    }

    await User.create(userData);

    // Save uploaded documents if any (passed as JSON string)
    const docsJson = formData.get('documents');
    if (docsJson) {
      try {
        const docs = JSON.parse(docsJson);
        if (Array.isArray(docs) && docs.length > 0) {
          const newDocs = docs.map(d => ({
            docType: d.docType,
            label: d.label,
            url: d.url,
            uploadedAt: new Date(),
            status: 'pending',
            adminNote: '',
          }));
          await User.updateOne(
            { username: username.toLowerCase().trim() },
            { $push: { documents: { $each: newDocs } } }
          );
        }
      } catch {}
    }

    return { success: true, pending: true };
  } catch (error) {
    console.error('Signup error:', error);
 
    if (error.code === 11000) {
      return { success: false, message: 'Username already taken' };
    }
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return { success: false, message: messages.join(', ') };
    }
 
    return { success: false, message: 'Server error' };
  }
}
