import React, { useState } from 'react';
import { User } from '../types';
import { UserPlus, LogIn, Briefcase, AlertCircle } from 'lucide-react';

interface AuthProps {
  onLogin: (user: User) => void;
}

const Auth: React.FC<AuthProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  // High difficulty password validation
  const validatePassword = (pwd: string): string | null => {
    if (pwd.length < 8) return "Password must be at least 8 characters long.";
    if (!/[A-Z]/.test(pwd)) return "Password must contain at least one uppercase letter.";
    if (!/[a-z]/.test(pwd)) return "Password must contain at least one lowercase letter.";
    if (!/[0-9]/.test(pwd)) return "Password must contain at least one number.";
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(pwd)) return "Password must contain at least one special character.";
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Retrieve existing users from "Database"
    const dbString = localStorage.getItem('prodai_users_db');
    const usersDb: any[] = dbString ? JSON.parse(dbString) : [];

    if (isLogin) {
      // LOGIN LOGIC
      const foundUser = usersDb.find(u => u.email === email && u.password === password);
      
      if (foundUser) {
        const userSession: User = {
          email: foundUser.email,
          name: foundUser.name
        };
        localStorage.setItem('prodai_user', JSON.stringify(userSession));
        onLogin(userSession);
      } else {
        setError("Invalid email or password. Please try again.");
      }
    } else {
      // SIGN UP LOGIC
      
      // 1. Validate Password Strength
      const passwordError = validatePassword(password);
      if (passwordError) {
        setError(passwordError);
        return;
      }

      // 2. Check if user exists
      if (usersDb.find(u => u.email === email)) {
        setError("User with this email already exists.");
        return;
      }

      // 3. Register User
      const newUser = { email, name, password };
      usersDb.push(newUser);
      localStorage.setItem('prodai_users_db', JSON.stringify(usersDb));

      // 4. Auto Login
      const userSession: User = {
        email: newUser.email,
        name: newUser.name
      };
      localStorage.setItem('prodai_user', JSON.stringify(userSession));
      onLogin(userSession);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 relative overflow-hidden">
      {/* Decorative background elements */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-blue-600/20 rounded-full blur-3xl"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-purple-600/20 rounded-full blur-3xl"></div>

      <div className="bg-white/10 backdrop-blur-lg p-8 rounded-2xl shadow-2xl w-full max-w-md border border-white/20 z-10">
        <div className="flex justify-center mb-6">
          <div className="bg-gradient-to-tr from-blue-500 to-purple-500 p-3 rounded-xl shadow-lg">
            <Briefcase className="w-8 h-8 text-white" />
          </div>
        </div>
        
        <h2 className="text-3xl font-bold text-center text-white mb-2">
          {isLogin ? 'Welcome Back' : 'Join ProdAI'}
        </h2>
        <p className="text-center text-slate-400 mb-6">
          {isLogin ? 'Your personal AI productivity assistant awaits.' : 'Start your journey to 10x productivity today.'}
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg flex items-start gap-2 text-red-200 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-slate-500 outline-none transition"
                placeholder="John Doe"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-slate-500 outline-none transition"
              placeholder="john@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 bg-slate-800/50 border border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-slate-500 outline-none transition"
              placeholder="••••••••"
            />
            {!isLogin && (
                <p className="text-xs text-slate-500 mt-1">
                    Must be 8+ chars, include Uppercase, Lowercase, Number & Special Char.
                </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-semibold py-3 rounded-lg shadow-lg transform transition active:scale-95 flex items-center justify-center gap-2"
          >
            {isLogin ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {isLogin ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => {
                setIsLogin(!isLogin);
                setError(null);
                setPassword('');
            }}
            className="text-sm text-blue-400 hover:text-blue-300 transition"
          >
            {isLogin ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default Auth;