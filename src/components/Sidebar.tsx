import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Home,
  LifeBuoy,
  Link2,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  PanelLeftClose,
  Phone,
  Printer,
  School,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AuthUser, PageId, SidebarCustomLink, SystemSupportContacts } from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { DefaultSystemEmblem, DEFAULT_SYSTEM_LOGO } from './LogoUploader';
import {
  isAiStudioLinkUrl,
  isStandaloneHtmlPageUrl,
  normalizeSidebarLinkUrl,
  resolveSidebarLinkHref,
} from '../utils/cloudVault';
import { formatTelHref, formatWhatsAppHref, hasAnySupportContact } from '../utils/text';

export interface NavItemConfig {
  id: PageId;
  icon: React.ComponentType<{ className?: string }>;
  iconColorClass: string;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dash', icon: Home, iconColorClass: 'text-amber-300' },
  { id: 'stu', icon: Users, iconColorClass: 'text-emerald-300' },
  { id: 'subj', icon: BookOpen, iconColorClass: 'text-sky-300' },
  { id: 'ent', icon: FileSpreadsheet, iconColorClass: 'text-violet-300' },
  { id: 'res', icon: ClipboardList, iconColorClass: 'text-purple-300' },
  { id: 'tat', icon: BarChart3, iconColorClass: 'text-indigo-300' },
  { id: 'rep', icon: FileText, iconColorClass: 'text-fuchsia-300' },
  { id: 'print_results', icon: Printer, iconColorClass: 'text-red-400' },
  { id: 'schools', icon: Building2, iconColorClass: 'text-rose-300' },
  { id: 'users', icon: UserCog, iconColorClass: 'text-cyan-300' },
  { id: 'announcements', icon: Megaphone, iconColorClass: 'text-rose-300' },
  { id: 'set', icon: Settings, iconColorClass: 'text-orange-300' },
];

interface SidebarProps {
  activePage: PageId;
  allowedPages: PageId[];
  onSelectPage: (page: PageId) => void;
  customLinks?: SidebarCustomLink[];
  showCustomLinks?: boolean;
  supportContacts?: SystemSupportContacts;
  schoolName: string;
  systemName?: string;
  systemLogo?: string;
  academicYear: number;
  user: AuthUser;
  onLogout: () => void;
  lang: Lang;
  /** Desktop collapsible state */
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  /** Mobile off-canvas drawer state */
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
  /** Highlights CHAPA MATOKEO with an animated New badge when unread published results exist */
  hasNewPublishedResults?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  allowedPages,
  onSelectPage,
  customLinks = [],
  showCustomLinks = true,
  supportContacts,
  schoolName,
  systemName,
  systemLogo,
  academicYear,
  user,
  onLogout,
  lang,
  desktopOpen,
  onToggleDesktop,
  mobileOpen,
  onToggleMobile,
  hasNewPublishedResults = false,
}) => {
  const t = TRANSLATIONS[lang];
  const brandTitle = (systemName || '').trim() || t.brand;
  const visibleItems = NAV_ITEMS.filter((item) => allowedPages.includes(item.id));
  const hasWardSchool = allowedPages.includes('ward_school');
  const hasWardOverall = allowedPages.includes('ward_overall');
  const hasWardSection = hasWardSchool || hasWardOverall;
  const isWardActive = activePage === 'ward_school' || activePage === 'ward_overall';
  const [wardMenuOpen, setWardMenuOpen] = useState<boolean>(isWardActive);
  const [supportMenuOpen, setSupportMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    if (isWardActive) {
      setWardMenuOpen(true);
    }
  }, [isWardActive]);

  useEffect(() => {
    setSupportMenuOpen(false);
  }, [activePage, mobileOpen]);

  const safeCustomLinks = showCustomLinks
    ? customLinks
        .map((item) => {
          const safeUrl = normalizeSidebarLinkUrl(item.url);
          return safeUrl ? { ...item, url: safeUrl } : null;
        })
        .filter((item): item is SidebarCustomLink => Boolean(item))
    : [];

  const handleSelect = (id: PageId) => {
    onSelectPage(id);
    onToggleMobile(false);
  };

  const sidebarSubtitle =
    user.role === 'super_admin' &&
    (!schoolName.trim() || activePage === 'schools' || activePage === 'users')
      ? t.roles.super_admin
      : schoolName.trim()
        ? `${schoolName.trim()} · ${academicYear}`
        : `${t.brandSub} · ${academicYear}`;

  return (
    <>
      {/* Mobile Off-Canvas Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#020c0a]/75 backdrop-blur-xs lg:hidden no-print"
          onClick={() => onToggleMobile(false)}
          aria-hidden="true"
        />
      )}

      {/* Framed Luminous Emerald-Obsidian Sidebar */}
      <aside
        aria-label={`${brandTitle} Navigation`}
        className={`no-print robema-sidebar-shell robema-sidebar-transition fixed top-0 left-0 z-50 h-screen w-[272px] flex flex-col text-slate-100 border-r lg:border border-emerald-400/40 lg:my-3 lg:ml-3 lg:h-[calc(100vh-1.5rem)] lg:rounded-2xl overflow-hidden shadow-2xl ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${desktopOpen ? 'lg:sticky lg:top-3 lg:translate-x-0 lg:shrink-0' : 'lg:fixed lg:-translate-x-full'}`}
      >
        {/* Sidebar Header: System Shield Crest */}
        <div className="px-4 py-4.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-11 w-11 flex items-center justify-center shrink-0 overflow-hidden ${
                systemLogo && systemLogo !== DEFAULT_SYSTEM_LOGO
                  ? 'rounded-xl bg-white p-1 shadow-sm ring-1 ring-[#F5C451]/70'
                  : 'rounded-full bg-[#09121C] ring-1 ring-[#38BDF8]/55 shadow-[0_0_16px_rgba(56,189,248,0.28)]'
              }`}
            >
              {systemLogo && systemLogo !== DEFAULT_SYSTEM_LOGO ? (
                <img
                  src={systemLogo}
                  alt={brandTitle}
                  className="h-full w-full object-contain"
                />
              ) : (
                <DefaultSystemEmblem className="h-full w-full" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-display text-[15px] font-extrabold tracking-wide text-white uppercase leading-tight truncate">
                {brandTitle}
              </div>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/85 truncate">
                {sidebarSubtitle}
              </p>
            </div>
          </div>

          {/* Collapse button (desktop) / Close button (mobile) */}
          <button
            type="button"
            onClick={onToggleDesktop}
            className="hidden lg:inline-flex items-center justify-center h-8 w-8 rounded-lg text-emerald-100/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451]"
            title={t.common.collapseSidebar}
            aria-label={t.common.collapseSidebar}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onToggleMobile(false)}
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg text-emerald-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451]"
            title={t.common.closeMenu}
            aria-label={t.common.closeMenu}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Capsule Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-2">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;

            const isRedAccent = item.id === 'print_results';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full border text-[12px] font-bold uppercase tracking-wider transition-all duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451] ${
                  isRedAccent
                    ? active
                      ? 'bg-gradient-to-r from-red-500/90 via-red-600/90 to-red-800/90 text-white border-red-300/80 shadow-[0_0_22px_-3px_rgba(239,68,68,0.65)]'
                      : 'border-red-400/55 bg-red-600/20 text-red-100 hover:bg-red-600/35 hover:border-red-300/80 hover:text-white'
                    : active
                      ? 'bg-gradient-to-r from-[#2DD4BF]/85 via-[#0D9488]/90 to-[#064E3B]/85 text-white border-[#5EEAD4]/60 shadow-[0_0_22px_-3px_rgba(45,212,191,0.55)]'
                      : 'border-white/12 bg-white/[0.03] text-emerald-50/85 hover:bg-white/[0.08] hover:border-teal-400/40 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      active ? 'text-[#FEF08A]' : item.iconColorClass
                    }`}
                  />
                  <span className="truncate">{t.nav[item.id]}</span>
                </span>
                {item.id === 'print_results' && hasNewPublishedResults && !active && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F5C451] text-[#7F1D1D] text-[10px] font-extrabold tracking-wide leading-none shadow-[0_0_10px_rgba(245,196,81,0.85)] animate-bounce shrink-0">
                    New
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-1.5 rounded-full bg-[#F5C451] shadow-[0_0_8px_rgba(245,196,81,0.8)] shrink-0"
                  />
                )}
              </button>
            );
          })}

          {hasWardSection && (
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => setWardMenuOpen((v) => !v)}
                aria-expanded={wardMenuOpen}
                className={`group relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full border text-[12px] font-bold uppercase tracking-wider transition-all duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451] ${
                  isWardActive
                    ? 'bg-gradient-to-r from-[#2DD4BF]/45 via-[#0D9488]/65 to-[#064E3B]/75 text-white border-[#5EEAD4]/55'
                    : 'border-white/12 bg-white/[0.03] text-emerald-50/85 hover:bg-white/[0.08] hover:border-teal-400/40 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Award
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isWardActive ? 'text-[#FEF08A]' : 'text-amber-300'
                    }`}
                  />
                  <span className="truncate">{t.nav.wardGroup}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-emerald-200/80 transition-transform duration-150 ${
                    wardMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {wardMenuOpen && (
                <div className="pl-3 space-y-1.5">
                  {hasWardSchool && (
                    <button
                      type="button"
                      onClick={() => handleSelect('ward_school')}
                      aria-current={activePage === 'ward_school' ? 'page' : undefined}
                      className={`group relative w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full border text-[12px] font-bold tracking-normal transition-all duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451] ${
                        activePage === 'ward_school'
                          ? 'bg-gradient-to-r from-[#2DD4BF]/85 via-[#0D9488]/90 to-[#064E3B]/85 text-white border-[#5EEAD4]/60 shadow-[0_0_18px_-4px_rgba(45,212,191,0.5)]'
                          : 'border-white/10 bg-white/[0.02] text-emerald-50/80 hover:bg-white/[0.08] hover:border-teal-400/35 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <School
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 shrink-0 ${
                            activePage === 'ward_school' ? 'text-[#FEF08A]' : 'text-teal-300'
                          }`}
                        />
                        <span className="truncate">{t.nav.ward_school}</span>
                      </span>
                      {activePage === 'ward_school' && (
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-1.5 rounded-full bg-[#F5C451] shrink-0"
                        />
                      )}
                    </button>
                  )}

                  {hasWardOverall && (
                    <button
                      type="button"
                      onClick={() => handleSelect('ward_overall')}
                      aria-current={activePage === 'ward_overall' ? 'page' : undefined}
                      className={`group relative w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full border text-[12px] font-bold tracking-normal transition-all duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451] ${
                        activePage === 'ward_overall'
                          ? 'bg-gradient-to-r from-[#2DD4BF]/85 via-[#0D9488]/90 to-[#064E3B]/85 text-white border-[#5EEAD4]/60 shadow-[0_0_18px_-4px_rgba(45,212,191,0.5)]'
                          : 'border-white/10 bg-white/[0.02] text-emerald-50/80 hover:bg-white/[0.08] hover:border-teal-400/35 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Award
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 shrink-0 ${
                            activePage === 'ward_overall' ? 'text-[#FEF08A]' : 'text-amber-300'
                          }`}
                        />
                        <span className="truncate">{t.nav.ward_overall}</span>
                      </span>
                      {activePage === 'ward_overall' && (
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-1.5 rounded-full bg-[#F5C451] shrink-0"
                        />
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {safeCustomLinks.length > 0 && (
            <div className="pt-2.5 mt-2.5 border-t border-white/10 space-y-2">
              {safeCustomLinks.map((link) => {
                const targetHref = resolveSidebarLinkHref(link);
                const isHtml =
                  isStandaloneHtmlPageUrl(link.url) ||
                  link.openAsHtml === true ||
                  (link.openAsHtml !== false && isAiStudioLinkUrl(link.url));
                return (
                  <a
                    key={link.id}
                    href={targetHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onToggleMobile(false)}
                    title={
                      isStandaloneHtmlPageUrl(link.url)
                        ? `${link.label} (HTML)`
                        : `${link.label} (${link.url})`
                    }
                    className="group relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full border border-cyan-400/25 bg-cyan-500/[0.06] text-emerald-50/90 hover:bg-cyan-500/15 hover:border-cyan-300/50 hover:text-white text-[12px] font-bold uppercase tracking-wider transition-all duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451]"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      {isHtml ? (
                        <FileText className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                      ) : (
                        <Link2 className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                      )}
                      <span className="truncate">{link.label}</span>
                    </span>
                    <ExternalLink
                      className="h-3.5 w-3.5 shrink-0 text-cyan-200/70 group-hover:text-white transition-colors"
                      aria-hidden="true"
                    />
                  </a>
                );
              })}
            </div>
          )}

          {hasAnySupportContact(supportContacts) && (
            <div className="pt-2.5 mt-2.5 border-t border-white/10">
              <button
                type="button"
                aria-expanded={supportMenuOpen}
                onClick={() => setSupportMenuOpen((prev) => !prev)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full border text-[12px] font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451] ${
                  supportMenuOpen
                    ? 'border-emerald-300/50 bg-emerald-500/20 text-white'
                    : 'border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-100 hover:bg-emerald-500/15 hover:border-emerald-300/45 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <LifeBuoy className="h-4 w-4 text-[#F5C451] shrink-0" aria-hidden="true" />
                  <span className="truncate">{lang === 'sw' ? 'MSAADA' : 'HELP'}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-emerald-200 transition-transform duration-150 ${
                    supportMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {supportMenuOpen && (
                <div className="mt-2 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-2.5 space-y-2">
                  {supportContacts?.note && (
                    <p className="text-[11px] text-emerald-100/80 leading-snug break-words">
                      {supportContacts.note}
                    </p>
                  )}
                  <div className="flex flex-col gap-1.5">
                    {formatTelHref(supportContacts?.phone) && (
                      <a
                        href={formatTelHref(supportContacts?.phone)!}
                        onClick={() => onToggleMobile(false)}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/20 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors truncate"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                        <span className="font-mono truncate">{supportContacts?.phone}</span>
                      </a>
                    )}
                    {formatWhatsAppHref(supportContacts?.whatsapp) && (
                      <a
                        href={formatWhatsAppHref(supportContacts?.whatsapp)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onToggleMobile(false)}
                        className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-600/25 hover:bg-emerald-600/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-50 transition-colors truncate"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          WhatsApp: <span className="font-mono">{supportContacts?.whatsapp}</span>
                        </span>
                      </a>
                    )}
                    {supportContacts?.email && (
                      <a
                        href={`mailto:${supportContacts.email}`}
                        onClick={() => onToggleMobile(false)}
                        title={supportContacts.email}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-black/20 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition-colors truncate"
                      >
                        <Mail className="h-3.5 w-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{supportContacts.email}</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Footer: Account Summary & Logout */}
        <div className="px-4 py-3.5 border-t border-white/10 space-y-2.5 bg-black/25">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[12px] font-semibold text-white truncate" title={user.username}>
              {user.fullName || user.username}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-100/75 min-w-0">
              <span className="text-[#F5C451] font-medium truncate">
                {t.roles[user.role]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-emerald-100/60 truncate">
                {user.username}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[36px] flex items-center justify-center gap-2 rounded-full border border-red-400/35 bg-red-500/15 hover:bg-red-500/25 active:scale-[0.985] px-3 py-1.5 text-[12px] font-bold uppercase tracking-wider text-red-100 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>
    </>
  );
};
