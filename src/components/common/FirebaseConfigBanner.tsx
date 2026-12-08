import React from 'react';
import { Flame, AlertTriangle } from 'lucide-react';
import { isFirebaseConfigured } from '@/lib/firebase';

export const FirebaseConfigBanner: React.FC = () => {
  if (isFirebaseConfigured) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-amber-950 no-print">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-start sm:items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
          <div>
            <span className="font-bold">Firebase Connection Required:</span> Add your{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
              VITE_FIREBASE_API_KEY
            </code>
            ,{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">
              VITE_FIREBASE_PROJECT_ID
            </code>{' '}
            and Web App keys to <code className="font-mono text-xs">.env</code>.
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 shrink-0">
          <Flame className="w-4 h-4 text-harvest-500" />
          <span>See README.md for Firebase setup</span>
        </div>
      </div>
    </div>
  );
};
