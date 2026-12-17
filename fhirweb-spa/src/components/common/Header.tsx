import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store';
import { logout } from '../../store/slices/authSlice';
import { clearRole } from '../../store/slices/uiSlice';
import { hasRealmRole, signOut } from '../../services/auth/oidc';
import { clearRecentPatientCache } from '../../utils/recentPatients';

const Header: React.FC = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, user, token } = useSelector(
    (state: RootState) => state.auth,
  );
  const canUseAgentBuilder =
    isAuthenticated && hasRealmRole(token, 'agentbuilder');
  const canUseDataAssets =
    isAuthenticated &&
    ['agentbuilder', 'tenant-admin', 'admin'].some((role) =>
      hasRealmRole(token, role),
    );
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const handleLogout = () => {
    clearRecentPatientCache();
    dispatch(logout());
    dispatch(clearRole());
    void signOut().catch((error) => {
      console.error('Unable to start OIDC sign-out:', error);
      navigate('/login');
    });
  };

  return (
    <header className="bg-blue-600 shadow-md">
      <div className="container mx-auto px-4 py-3">
        <div className="flex justify-between items-center gap-3">
          {/* Left: Logo + Current User */}
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-white text-lg md:text-xl font-bold whitespace-nowrap"
            >
              AgentiFHIR Platform
            </Link>
            {isAuthenticated && (
              <span className="text-white text-xs md:text-sm font-medium truncate">
                {user?.name || 'User'}
              </span>
            )}
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex">
            <ul className="flex space-x-4 text-white items-center">
              <li>
                <Link to="/" className="hover:text-blue-200 transition-colors">
                  Home
                </Link>
              </li>
              {canUseDataAssets && (
                <li>
                  <Link
                    to="/data-assets"
                    className="hover:text-blue-200 transition-colors"
                  >
                    Service Marketplace
                  </Link>
                </li>
              )}
              {canUseAgentBuilder && (
                <li>
                  <Link
                    to="/agent-builder"
                    className="hover:text-blue-200 transition-colors"
                  >
                    Agent Marketplace
                  </Link>
                </li>
              )}
              {isAuthenticated ? (
                <>
                  <li>
                    <button
                      onClick={handleLogout}
                      className="hover:text-blue-200 transition-colors"
                    >
                      Logout
                    </button>
                  </li>
                  <li className="relative">
                    <button
                      type="button"
                      aria-label="More navigation links"
                      aria-expanded={moreMenuOpen}
                      title="More navigation links"
                      onClick={() => setMoreMenuOpen((open) => !open)}
                      className="rounded p-1 hover:bg-blue-700 hover:text-blue-100"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="h-5 w-5"
                        aria-hidden="true"
                      >
                        <circle cx="5" cy="12" r="1.7" />
                        <circle cx="12" cy="12" r="1.7" />
                        <circle cx="19" cy="12" r="1.7" />
                      </svg>
                    </button>
                    {moreMenuOpen && (
                      <div className="absolute right-0 top-full z-50 mt-2 w-40 rounded-lg bg-blue-700 py-1 shadow-lg">
                        <Link
                          to="/events"
                          onClick={() => setMoreMenuOpen(false)}
                          className="block px-4 py-2 text-sm text-white hover:bg-blue-800"
                        >
                          Events
                        </Link>
                        <Link
                          to="/my-approvals"
                          onClick={() => setMoreMenuOpen(false)}
                          className="block px-4 py-2 text-sm text-white hover:bg-blue-800"
                        >
                          My Approvals
                        </Link>
                        <Link
                          to="/webhooks"
                          onClick={() => setMoreMenuOpen(false)}
                          className="block px-4 py-2 text-sm text-white hover:bg-blue-800"
                        >
                          Webhooks
                        </Link>
                      </div>
                    )}
                  </li>
                </>
              ) : (
                <li>
                  <Link
                    to="/login"
                    className="hover:text-blue-200 transition-colors"
                  >
                    Login
                  </Link>
                </li>
              )}
            </ul>
          </nav>

          {/* Mobile: Menu Dropdown */}
          <div className="md:hidden flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="text-white hover:text-blue-200 p-2 rounded transition-colors"
                title="Menu"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-6 h-6"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                  />
                </svg>
              </button>

              {/* Dropdown Menu */}
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-blue-700 rounded-lg shadow-lg z-50">
                  <nav className="flex flex-col">
                    <Link
                      to="/"
                      onClick={() => setMenuOpen(false)}
                      className="px-4 py-2 text-white hover:bg-blue-800 transition-colors rounded-t-lg"
                    >
                      Home
                    </Link>
                    {canUseDataAssets && (
                      <Link
                        to="/data-assets"
                        onClick={() => setMenuOpen(false)}
                        className="px-4 py-2 text-white hover:bg-blue-800 transition-colors"
                      >
                        Service Marketplace
                      </Link>
                    )}
                    {canUseAgentBuilder && (
                      <Link
                        to="/agent-builder"
                        onClick={() => setMenuOpen(false)}
                        className="px-4 py-2 text-white hover:bg-blue-800 transition-colors"
                      >
                        Agent Marketplace
                      </Link>
                    )}
                    {isAuthenticated && (
                      <>
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            handleLogout();
                          }}
                          className="px-4 py-2 text-white hover:bg-blue-800 transition-colors text-left rounded-b-lg"
                        >
                          Logout
                        </button>
                        <button
                          type="button"
                          aria-label="More navigation links"
                          aria-expanded={moreMenuOpen}
                          onClick={() => setMoreMenuOpen((open) => !open)}
                          className="flex w-full items-center justify-between px-4 py-2 text-left text-white hover:bg-blue-800 transition-colors"
                        >
                          More
                          <svg
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            className="h-5 w-5"
                            aria-hidden="true"
                          >
                            <circle cx="5" cy="12" r="1.7" />
                            <circle cx="12" cy="12" r="1.7" />
                            <circle cx="19" cy="12" r="1.7" />
                          </svg>
                        </button>
                        {moreMenuOpen && (
                          <div className="border-t border-blue-600 py-1">
                            <Link
                              to="/events"
                              onClick={() => {
                                setMenuOpen(false);
                                setMoreMenuOpen(false);
                              }}
                              className="block px-6 py-2 text-sm text-white hover:bg-blue-800"
                            >
                              Events
                            </Link>
                            <Link
                              to="/my-approvals"
                              onClick={() => {
                                setMenuOpen(false);
                                setMoreMenuOpen(false);
                              }}
                              className="block px-6 py-2 text-sm text-white hover:bg-blue-800"
                            >
                              My Approvals
                            </Link>
                            <Link
                              to="/webhooks"
                              onClick={() => {
                                setMenuOpen(false);
                                setMoreMenuOpen(false);
                              }}
                              className="block px-6 py-2 text-sm text-white hover:bg-blue-800"
                            >
                              Webhooks
                            </Link>
                          </div>
                        )}
                      </>
                    )}
                  </nav>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
