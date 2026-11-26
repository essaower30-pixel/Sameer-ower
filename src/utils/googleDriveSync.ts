import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { auth } from '../firebase';
import { CustomerOrder, SupplierPurchaseInvoice, WorkshopExpense, WorkshopSettings } from '../types';

export interface WorkshopBackupPayload {
  version: string;
  timestamp: string;
  workshopName: string;
  settings: WorkshopSettings;
  orders: CustomerOrder[];
  purchases: SupplierPurchaseInvoice[];
  expenses: WorkshopExpense[];
}

export interface DriveFileInfo {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

const DRIVE_FILE_NAME = 'al_warsha_backup.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

// Memory-only access token cache (CRITICAL: never persist token to localStorage/sessionStorage)
let inMemoryAccessToken: string | null = null;
let isSigningIn = false;

const provider = new GoogleAuthProvider();
provider.addScope(DRIVE_SCOPE);

/**
 * Initialize Google Auth state listener.
 */
export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user && inMemoryAccessToken) {
      if (onAuthSuccess) onAuthSuccess(user, inMemoryAccessToken);
    } else {
      if (!isSigningIn) {
        inMemoryAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    }
  });
};

/**
 * Sign in with Google with Drive scope.
 */
export const signInWithGoogleDrive = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('لم يتم استلام مفتاح الوصول من حساب قوقل');
    }
    inMemoryAccessToken = credential.accessToken;
    return { user: result.user, accessToken: inMemoryAccessToken };
  } catch (error: any) {
    console.error('Google Drive Sign-in Error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Get current in-memory access token.
 */
export const getDriveAccessToken = (): string | null => {
  return inMemoryAccessToken;
};

/**
 * Sign out from Google.
 */
export const signOutGoogleDrive = async (): Promise<void> => {
  inMemoryAccessToken = null;
  await signOut(auth);
};

/**
 * Search for an existing backup file in Google Drive.
 */
export const findBackupInDrive = async (
  accessToken: string,
  filename: string = DRIVE_FILE_NAME
): Promise<DriveFileInfo | null> => {
  const query = encodeURIComponent(`name = '${filename}' and trashed = false`);
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,size)&spaces=drive`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`خطأ في البحث في قوقل درايف: ${response.statusText} (${errorText})`);
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    return data.files[0] as DriveFileInfo;
  }
  return null;
};

/**
 * List all backup files in Google Drive.
 */
export const listDriveBackups = async (
  accessToken: string
): Promise<DriveFileInfo[]> => {
  const query = encodeURIComponent(`name contains 'backup' and trashed = false`);
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,size)&spaces=drive&orderBy=modifiedTime desc`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    return [];
  }

  const data = await response.json();
  return data.files || [];
};

/**
 * Upload or Update backup payload in Google Drive.
 */
export const saveBackupToGoogleDrive = async (
  payload: WorkshopBackupPayload,
  accessToken: string,
  filename: string = DRIVE_FILE_NAME
): Promise<{ fileId: string; modifiedTime: string }> => {
  const existingFile = await findBackupInDrive(accessToken, filename);
  const jsonContent = JSON.stringify(payload, null, 2);

  if (existingFile) {
    // Update existing file content
    const response = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: jsonContent,
      }
    );

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`فشل تحديث النسخة الاحتياطية في درايف: ${err}`);
    }

    const updated = await response.json();
    return {
      fileId: updated.id || existingFile.id,
      modifiedTime: new Date().toISOString(),
    };
  } else {
    // Create new file using multipart upload
    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const metadata = {
      name: filename,
      mimeType: 'application/json',
      description: `نسخة احتياطية لبيانات ورشة ${payload.workshopName || ''} تم إنشاؤها عبر تطبيق ورشة الألمنيوم`,
    };

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      jsonContent +
      closeDelimiter;

    const response = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartRequestBody,
      }
    );

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`فشل رفع النسخة الاحتياطية الجديدة إلى درايف: ${err}`);
    }

    const created = await response.json();
    return {
      fileId: created.id,
      modifiedTime: new Date().toISOString(),
    };
  }
};

/**
 * Fetch and parse backup payload from Google Drive.
 */
export const restoreBackupFromGoogleDrive = async (
  accessToken: string,
  filename: string = DRIVE_FILE_NAME
): Promise<WorkshopBackupPayload> => {
  const existingFile = await findBackupInDrive(accessToken, filename);
  if (!existingFile) {
    throw new Error(`لم يتم العثور على ملف النسخة الاحتياطية (${filename}) في حساب Google Drive.`);
  }

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${existingFile.id}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`فشل تحميل الملف من Google Drive: ${err}`);
  }

  const parsed = await response.json();
  if (!parsed || (!parsed.orders && !parsed.settings && !parsed.purchases)) {
    throw new Error('صيغة ملف النسخة الاحتياطية غير متوافقة.');
  }

  return parsed as WorkshopBackupPayload;
};
