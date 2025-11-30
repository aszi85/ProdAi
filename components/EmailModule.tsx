import React, { useState, useEffect } from 'react';
import { Email, User } from '../types';
import { generateEmailReply } from '../services/geminiService';
import { Mail, Reply, Check, RefreshCw, Link, Shield, AlertTriangle, Plug } from 'lucide-react';

interface EmailModuleProps {
  user: User;
}

const EmailModule: React.FC<EmailModuleProps> = ({ user }) => {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [emails, setEmails] = useState<Email[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [loadingReply, setLoadingReply] = useState(false);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    // Check connection status on mount
    const connectedStatus = localStorage.getItem(`prodai_email_connected_${user.email}`);
    if (connectedStatus === 'true') {
      setIsConnected(true);
      generateMockEmails();
    }
  }, [user.email]);

  const generateMockEmails = () => {
    // Simulate emails tailored to the user
    const mocks: Email[] = [
      { 
        id: '1', 
        from: 'boss@company.com', 
        subject: 'Urgent: Project Deadline', 
        body: `Hi ${user.name},\n\nWe need to discuss the project timeline. Can you meet today at 2 PM?`, 
        isReplied: false 
      },
      { 
        id: '2', 
        from: 'client@service.com', 
        subject: 'Feedback on Deliverables', 
        body: `Dear ${user.name},\n\nThe designs look great, but we have some concerns about the color palette. Please advise.`, 
        isReplied: false 
      },
      { 
        id: '3', 
        from: 'newsletter@productivity.com', 
        subject: 'Weekly Digest', 
        body: `Hello ${user.name},\n\nHere are the top 5 tips for productivity this week to help you crush your goals...`, 
        isReplied: false 
      },
    ];
    setEmails(mocks);
  };

  const handleConnect = () => {
    setConnecting(true);
    // Simulate API connection delay
    setTimeout(() => {
      localStorage.setItem(`prodai_email_connected_${user.email}`, 'true');
      setIsConnected(true);
      setConnecting(false);
      generateMockEmails();
    }, 1500);
  };

  const handleDisconnect = () => {
      if(confirm("Are you sure you want to disconnect your email?")) {
        localStorage.removeItem(`prodai_email_connected_${user.email}`);
        setIsConnected(false);
        setEmails([]);
        setSelectedEmail(null);
      }
  };

  const handleGenerateReply = async (email: Email) => {
    setLoadingReply(true);
    const reply = await generateEmailReply(email.body, email.from);
    setEmails(prev => prev.map(e => e.id === email.id ? { ...e, generatedReply: reply } : e));
    setSelectedEmail(prev => prev?.id === email.id ? { ...prev, generatedReply: reply } : prev);
    setLoadingReply(false);
  };

  const handleSendReply = (id: string) => {
    setEmails(prev => prev.map(e => e.id === id ? { ...e, isReplied: true, generatedReply: undefined } : e));
    if (selectedEmail?.id === id) {
        setSelectedEmail(prev => prev ? {...prev, isReplied: true, generatedReply: undefined} : null);
    }
    alert("Reply sent! (Simulated)");
  };

  // --- Connection Screen ---
  if (!isConnected) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-100 p-8 text-center">
          <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <Plug className="w-10 h-10 text-blue-600" />
          </div>
          
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Connect Smart Email</h2>
          <p className="text-slate-500 mb-8">
            Connect your email account <strong>{user.email}</strong> to enable AI-powered summaries, auto-replies, and intelligent prioritization.
          </p>

          <div className="bg-slate-50 rounded-lg p-4 mb-8 text-left text-sm text-slate-600 border border-slate-200">
            <div className="flex items-start gap-3 mb-2">
                <Shield className="w-4 h-4 text-green-600 mt-0.5" />
                <span>ProdAI will only access your emails to provide productivity insights.</span>
            </div>
            <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5" />
                <span>We do not store your credentials. This is a secure simulation.</span>
            </div>
          </div>

          <button
            onClick={handleConnect}
            disabled={connecting}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition flex items-center justify-center gap-2"
          >
            {connecting ? (
                <>
                    <RefreshCw className="w-5 h-5 animate-spin" /> Connecting...
                </>
            ) : (
                <>
                    <Link className="w-5 h-5" /> Connect Account
                </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // --- Inbox Interface ---
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[calc(100vh-6rem)]">
      {/* List */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
            <div className="flex items-center gap-2">
                <h2 className="font-semibold text-slate-700">Inbox</h2>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{user.email}</span>
            </div>
            <div className="flex gap-2">
                <button onClick={handleDisconnect} className="text-slate-400 hover:text-red-500 transition" title="Disconnect Email">
                    <Plug className="w-4 h-4" />
                </button>
                <button title="Refresh" className="text-slate-400 hover:text-blue-600 transition">
                    <RefreshCw className="w-4 h-4 hover:rotate-180 transition" />
                </button>
            </div>
        </div>
        <div className="overflow-y-auto flex-1">
          {emails.map(email => (
            <div
              key={email.id}
              onClick={() => setSelectedEmail(email)}
              className={`p-4 border-b border-slate-100 cursor-pointer transition hover:bg-slate-50 ${selectedEmail?.id === email.id ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''}`}
            >
              <div className="font-semibold text-slate-800 truncate">{email.from}</div>
              <div className="text-sm text-slate-600 truncate">{email.subject}</div>
              {email.isReplied && <span className="text-xs text-green-600 flex items-center gap-1 mt-1"><Check className="w-3 h-3"/> Replied</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Detail */}
      <div className="md:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
        {selectedEmail ? (
          <>
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-800 mb-2">{selectedEmail.subject}</h2>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Mail className="w-4 h-4" /> <span>{selectedEmail.from}</span>
              </div>
            </div>
            
            <div className="p-6 flex-1 overflow-y-auto">
              <p className="text-slate-700 whitespace-pre-wrap">{selectedEmail.body}</p>
              
              {selectedEmail.generatedReply && (
                <div className="mt-8 p-4 bg-indigo-50 border border-indigo-100 rounded-lg">
                  <div className="flex items-center gap-2 mb-2 text-indigo-800 font-semibold">
                    <SparklesIcon /> AI Draft
                  </div>
                  <textarea
                    className="w-full bg-white p-3 rounded border border-indigo-200 text-slate-700 text-sm h-32 focus:ring-2 focus:ring-indigo-500 outline-none"
                    value={selectedEmail.generatedReply}
                    onChange={(e) => setSelectedEmail({...selectedEmail, generatedReply: e.target.value})}
                  />
                  <div className="flex justify-end mt-2">
                    <button 
                      onClick={() => handleSendReply(selectedEmail.id)}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
                    >
                      Send Reply
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
              {!selectedEmail.isReplied && !selectedEmail.generatedReply && (
                <button
                    onClick={() => handleGenerateReply(selectedEmail)}
                    disabled={loadingReply}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition shadow-sm"
                >
                    {loadingReply ? 'Drafting...' : <><SparklesIcon /> Draft AI Reply</>}
                </button>
              )}
              <button disabled={selectedEmail.isReplied} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition shadow-sm disabled:opacity-50">
                 <Reply className="w-4 h-4" /> Reply Manually
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
            <Mail className="w-16 h-16 mb-4 opacity-20" />
            <p>Select an email to view</p>
          </div>
        )}
      </div>
    </div>
  );
};

const SparklesIcon = () => (
  <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
  </svg>
);

export default EmailModule;