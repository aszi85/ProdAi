import React, { useState, useEffect } from 'react';
import { ViewState, User, Task } from './types';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import Assistant from './components/Assistant';
import EmailModule from './components/EmailModule';
import FileManager from './components/FileManager';
import Analytics from './components/Analytics';
import { LayoutDashboard, MessageSquare, Mail, FileText, BarChart3, HelpCircle, LogOut, User as UserIcon } from 'lucide-react';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<ViewState>(ViewState.DASHBOARD);
  
  // Initialize tasks from localStorage
  const [tasks, setTasks] = useState<Task[]>(() => {
    const savedTasks = localStorage.getItem('prodai_tasks');
    return savedTasks ? JSON.parse(savedTasks) : [];
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('prodai_user');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  // Save tasks to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('prodai_tasks', JSON.stringify(tasks));
  }, [tasks]);

  const handleLogout = () => {
    localStorage.removeItem('prodai_user');
    setUser(null);
  };

  if (!user) {
    return <Auth onLogin={setUser} />;
  }

  const NavItem = ({ view, icon: Icon, label }: { view: ViewState, icon: any, label: string }) => (
    <button
      onClick={() => setCurrentView(view)}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
        currentView === view 
          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' 
          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Icon className="w-5 h-5" />
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-white border-r border-slate-200 p-6 flex flex-col justify-between h-auto md:h-screen sticky top-0 z-20">
        <div>
          <div className="flex items-center gap-3 mb-10 px-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center text-white font-bold">
              AI
            </div>
            <span className="text-xl font-bold text-slate-800 tracking-tight">ProdAI</span>
          </div>

          <nav className="space-y-2">
            <NavItem view={ViewState.DASHBOARD} icon={LayoutDashboard} label="Dashboard" />
            <NavItem view={ViewState.ASSISTANT} icon={MessageSquare} label="AI Assistant" />
            <NavItem view={ViewState.ANALYTICS} icon={BarChart3} label="Analytics" />
            <NavItem view={ViewState.EMAILS} icon={Mail} label="Smart Email" />
            <NavItem view={ViewState.FILES} icon={FileText} label="File Organizer" />
          </nav>
        </div>

        <div className="space-y-4 pt-6 border-t border-slate-100">
          <div className="flex items-center gap-3 px-4 py-2 bg-slate-50 rounded-xl">
             <div className="bg-slate-200 p-2 rounded-full">
                <UserIcon className="w-4 h-4 text-slate-600"/>
             </div>
             <div className="overflow-hidden">
                <p className="text-sm font-semibold text-slate-800 truncate">{user.name}</p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
             </div>
          </div>
          
          <button 
             onClick={() => setCurrentView(ViewState.HELP)}
             className="w-full flex items-center gap-3 px-4 py-2 text-sm text-slate-500 hover:text-slate-800 transition"
          >
             <HelpCircle className="w-4 h-4" /> Help Desk
          </button>

          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-500 hover:bg-red-50 hover:text-red-600 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto h-screen">
        {currentView === ViewState.DASHBOARD && <Dashboard tasks={tasks} setTasks={setTasks} />}
        {currentView === ViewState.ASSISTANT && <Assistant />}
        {currentView === ViewState.ANALYTICS && <Analytics />}
        {currentView === ViewState.EMAILS && <EmailModule user={user} />}
        {currentView === ViewState.FILES && <FileManager />}
        
        {currentView === ViewState.HELP && (
            <div className="max-w-2xl mx-auto bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <HelpCircle className="w-8 h-8 text-blue-600" />
                </div>
                <h2 className="text-2xl font-bold text-slate-800 mb-4">Help Desk & Support</h2>
                <p className="text-slate-600 mb-8">Having trouble? Our AI support team is here to help 24/7. Alternatively, contact human support.</p>
                
                <div className="grid gap-4 text-left">
                    <div className="p-4 border rounded-lg hover:border-blue-500 transition cursor-pointer">
                        <h3 className="font-semibold text-slate-800">Email Support</h3>
                        <p className="text-sm text-slate-500">support@prodai.example.com</p>
                    </div>
                    <div className="p-4 border rounded-lg hover:border-blue-500 transition cursor-pointer">
                        <h3 className="font-semibold text-slate-800">Documentation</h3>
                        <p className="text-sm text-slate-500">Read the user guide and API docs.</p>
                    </div>
                </div>
            </div>
        )}
      </main>
    </div>
  );
};

export default App;