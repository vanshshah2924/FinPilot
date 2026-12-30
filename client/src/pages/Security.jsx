
import { Link } from "react-router-dom";

export default function Security() {
  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Security</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage your FinPilot account security.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-3">
        <h2 className="text-lg font-semibold">Password & Authentication</h2>
        <p className="text-sm text-gray-500">
          Change your password to help keep your account secure.
        </p>
        <Link
          to="/settings"
          className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          Go to Settings
        </Link>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <h2 className="text-lg font-semibold">Email Verification</h2>
        <p className="text-sm text-gray-500 mt-2">
          Email verification controls can be connected to your security API.
        </p>
      </div>
    </div>
  );
}
