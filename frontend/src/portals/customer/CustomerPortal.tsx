import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Truck,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type { HomepageSectionConfig, ProductWithDetails, Review } from '../../../../shared/types/index.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { SafeProductImage } from '../../components/common/CommonUI';
import { CartDrawer, CheckoutView } from './CheckoutAndRazorpay';
import {
  CustomerAccountView,
  OptionalPcBuilderView,
  OptionalRepairBookingView,
} from './CustomerAccountAndModules';
import { ProductCard } from './ProductCard';
import { ProductDetailView } from './ProductDetailView';

type CustomerRoute =
  | { view: 'home' }
  | { view: 'catalog'; category?: string; dealsOnly?: boolean; initialSearch?: string }
  | { view: 'product'; slug: string }
  | { view: 'checkout' }
  | { view: 'account' }
  | { view: 'pc-builder' }
  | { view: 'repair-booking' };

interface CustomerPortalProps {
  onOpenPortal: (portal: 'customer' | 'shop-admin' | 'platform-admin') => void;
  onOpenAuth: (tab?: 'login' | 'register' | 'claim_owner') => void;
}

export const CustomerPortal: React.FC<CustomerPortalProps> = ({ onOpenPortal, onOpenAuth }) => {
  const { config, categories, brands, isFeatureActive } = useConfig();
  const { user, isShopStaff, isSuperAdmin, needsOwnerSetup } = useAuth();
  const { totalCount, setDrawerOpen } = useCart();

  const [route, setRoute] = useState<CustomerRoute>({ view: 'home' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  // Storefront data
  const [products, setProducts] = useState<ProductWithDetails[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Catalogue filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'newest'>('featured');
  const [dealsFilter, setDealsFilter] = useState(false);

  const loadProducts = async (params?: {
    category?: string;
    brand?: string;
    search?: string;
    inStock?: boolean;
    deals?: boolean;
    sort?: string;
  }) => {
    setLoadingProducts(true);
    try {
      const qs = new URLSearchParams();
      if (params?.category && params.category !== 'all') qs.set('category', params.category);
      if (params?.brand && params.brand !== 'all') qs.set('brand', params.brand);
      if (params?.search) qs.set('search', params.search);
      if (params?.inStock) qs.set('availability', 'in_stock');
      if (params?.deals) qs.set('deals', 'true');
      if (params?.sort) qs.set('sort', params.sort);
      qs.set('limit', '48');
      const res = await apiRequest<{ items: ProductWithDetails[] }>(
        `/api/v1/catalog/products?${qs.toString()}`
      );
      setProducts(res.items);
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    loadProducts();
    apiRequest<{ reviews: Review[] }>('/api/v1/reviews')
      .then((res) => setReviews(res.reviews.slice(0, 3)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (route.view === 'catalog') {
      loadProducts({
        category: selectedCategory,
        brand: selectedBrand,
        search: searchQuery,
        inStock: inStockOnly,
        deals: dealsFilter,
        sort: sortBy,
      });
    } else if (route.view === 'home') {
      loadProducts();
    }
  }, [route.view, selectedCategory, selectedBrand, searchQuery, inStockOnly, dealsFilter, sortBy]);

  const navigateToCatalog = (category = 'all', deals = false) => {
    setSelectedCategory(category);
    setSelectedBrand('all');
    setDealsFilter(deals);
    setRoute({ view: 'catalog', category, dealsOnly: deals });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToProduct = (slug: string) => {
    setRoute({ view: 'product', slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!config) return null;

  const visibleSections = [...config.homepageSections]
    .filter((s) => s.visible)
    .sort((a, b) => a.order - b.order);

  const slides = config.heroSlides;
  const activeSlide = slides[heroSlideIdx % slides.length] || slides[0];
  const pcBuilderActive = isFeatureActive('pcBuilder');
  const repairBookingActive = isFeatureActive('repairBooking');

  const renderHomepageSection = (section: HomepageSectionConfig) => {
    switch (section.type) {
      case 'hero':
        return (
          <section key={section.id} className="border-b sc-border" style={{ backgroundColor: 'var(--sc-surface)' }}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                  <p className="text-xs font-semibold tracking-wide sc-text-primary">
                    {activeSlide.kicker}
                  </p>
                  <h1
                    className="font-display font-extrabold tracking-tight leading-[1.12] max-w-xl"
                    style={{ fontSize: 'clamp(2rem, 3.8vw, 3.25rem)', color: 'var(--sc-text)' }}
                  >
                    {activeSlide.headline}
                  </h1>
                  <p className="text-base sc-text-muted leading-relaxed max-w-lg">
                    {activeSlide.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => navigateToCatalog(activeSlide.ctaCategory || 'all')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold sc-btn-primary whitespace-nowrap"
                    >
                      {activeSlide.ctaLabel}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateToCatalog('all', true)}
                      className="px-5 py-3 text-sm font-semibold border sc-border rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      View Active Offers
                    </button>
                  </div>

                  {slides.length > 1 && (
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setHeroSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
                        className="p-2 border sc-border rounded-lg hover:bg-slate-50"
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroSlideIdx((i) => (i + 1) % slides.length)}
                        className="p-2 border sc-border rounded-lg hover:bg-slate-50"
                        aria-label="Next slide"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-mono sc-text-muted ml-1 tabular-nums">
                        0{(heroSlideIdx % slides.length) + 1} / 0{slides.length}
                      </span>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6">
                  <div className="h-full min-h-[260px] sm:min-h-[340px] rounded-xl overflow-hidden border sc-border bg-slate-100">
                    <SafeProductImage
                      src={activeSlide.imageUrl}
                      alt={activeSlide.headline}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'categories':
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="text-2xl font-display font-bold">{section.title}</h2>
                {section.subtitle && <p className="text-sm sc-text-muted mt-1">{section.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => navigateToCatalog('all')}
                className="text-sm font-semibold sc-text-primary hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
              >
                All Products <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigateToCatalog(cat.slug)}
                  className="group sc-surface border overflow-hidden text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <SafeProductImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-sm font-display font-bold truncate">{cat.name}</h3>
                    <p className="text-xs sc-text-muted line-clamp-1 mt-0.5">{cat.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );

      case 'featured_products': {
        const featuredList = products.filter((p) => p.featured).slice(0, 6);
        const list = featuredList.length > 0 ? featuredList : products.slice(0, 6);
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="text-2xl font-display font-bold">{section.title}</h2>
                {section.subtitle && <p className="text-sm sc-text-muted mt-1">{section.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => navigateToCatalog('all')}
                className="text-sm font-semibold sc-text-primary hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
              >
                Explore Full Catalogue <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {loadingProducts ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-96 bg-slate-200/70 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {list.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onSelect={navigateToProduct}
                    onRequireAuth={() => onOpenAuth('login')}
                  />
                ))}
              </div>
            )}
          </section>
        );
      }

      case 'todays_deals': {
        const deals = products
          .filter((p) => p.isDeal || p.variants.some((v) => v.effectivePrice.campaignDiscountPaise > 0))
          .slice(0, 3);
        if (deals.length === 0) return null;
        return (
          <section key={section.id} className="border-y sc-border" style={{ backgroundColor: 'var(--sc-surface)' }}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-display font-bold">{section.title}</h2>
                  {section.subtitle && <p className="text-sm sc-text-muted mt-1">{section.subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => navigateToCatalog('all', true)}
                  className="text-sm font-semibold sc-text-primary hover:underline inline-flex items-center gap-1"
                >
                  View All Offers <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {deals.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onSelect={navigateToProduct}
                    onRequireAuth={() => onOpenAuth('login')}
                  />
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'why_shop_with_us':
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div>
              <h2 className="text-2xl font-display font-bold">{section.title}</h2>
              {section.subtitle && <p className="text-sm sc-text-muted mt-1">{section.subtitle}</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Genuine GST Invoicing & Warranty',
                  desc: 'Every system and component ships with a proper GST tax invoice and official manufacturer India warranty.',
                },
                {
                  icon: Truck,
                  title: 'Live Stock & Insured Delivery',
                  desc: 'Real-time SKU stock reservation prevents overselling. Local Chalisgaon dispatch and pan-India courier options.',
                },
                {
                  icon: Wrench,
                  title: 'Local Technical Guidance',
                  desc: 'Honest configuration advice for students, offices, CAD engineers, and creators right from our Chalisgaon branch.',
                },
              ].map((item) => (
                <div key={item.title} className="sc-surface border p-6 space-y-2.5">
                  <item.icon className="w-6 h-6 sc-text-primary" />
                  <h3 className="text-base font-display font-bold">{item.title}</h3>
                  <p className="text-sm sc-text-muted leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'reviews':
        if (!isFeatureActive('customerReviews') || reviews.length === 0) return null;
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div>
              <h2 className="text-2xl font-display font-bold">{section.title}</h2>
              {section.subtitle && <p className="text-sm sc-text-muted mt-1">{section.subtitle}</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {reviews.map((rev) => (
                <div key={rev.id} className="sc-surface border p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-sm">{rev.customerName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {rev.rating}.0
                    </span>
                  </div>
                  <p className="text-sm font-semibold">{rev.title}</p>
                  <p className="text-xs sc-text-muted leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'branch_contact':
        return (
          <section key={section.id} className="border-t sc-border" style={{ backgroundColor: 'var(--sc-surface)' }}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-6 space-y-3">
                  <h2 className="text-2xl font-display font-bold">{section.title}</h2>
                  <p className="text-sm sc-text-muted leading-relaxed">
                    {config.branch.branchName} · {config.branch.city}, {config.branch.state},{' '}
                    {config.branch.country}
                  </p>
                  {!config.branch.verified && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                      Demonstration configuration active: branch address, phone, email, hours, and GSTIN
                      below are clearly labelled placeholders until verified by the business owner.
                    </p>
                  )}
                </div>
                <div className="lg:col-span-6 sc-canvas border sc-border rounded-xl p-6 space-y-2.5 text-sm">
                  <p className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 sc-text-primary shrink-0 mt-0.5" />
                    <span>{config.branch.addressPlaceholder}</span>
                  </p>
                  <p className="text-xs sc-text-muted">Phone: {config.branch.phonePlaceholder}</p>
                  <p className="text-xs sc-text-muted">Email: {config.branch.emailPlaceholder}</p>
                  <p className="text-xs sc-text-muted">Hours: {config.branch.hoursPlaceholder}</p>
                  <p className="text-xs font-mono sc-text-muted">GSTIN: {config.branch.gstPlaceholder}</p>
                </div>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col sc-canvas">
      {/* Slim Utility & Announcement Strip (<= 36px height) */}
      {config.announcementEnabled && !bannerDismissed && (
        <div
          className="text-white text-xs px-4 py-2"
          style={{ backgroundColor: 'var(--sc-secondary)' }}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="truncate">{config.announcementText}</p>
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() =>
                  isShopStaff
                    ? onOpenPortal('shop-admin')
                    : onOpenAuth(needsOwnerSetup ? 'claim_owner' : 'login')
                }
                className="underline hover:opacity-90 whitespace-nowrap font-medium"
              >
                {isShopStaff ? 'Shop Portal' : needsOwnerSetup ? 'Claim Owner Portal' : 'Staff Login'}
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenPortal('platform-admin')}
                  className="underline hover:opacity-90 whitespace-nowrap font-medium hidden sm:inline"
                >
                  Platform Admin
                </button>
              )}
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss announcement"
                className="opacity-75 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract Header */}
      <header
        className="sticky top-0 z-30 border-b sc-border"
        style={{ backgroundColor: 'var(--sc-surface)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand SVG Wordmark (single element, whitespace-nowrap) */}
          <button
            type="button"
            onClick={() => setRoute({ view: 'home' })}
            className="flex items-center shrink-0 focus-visible:outline-none"
            aria-label={config.businessName}
          >
            <img
              src={config.logoUrl}
              alt={config.businessName}
              className="h-9 sm:h-10 w-auto"
            />
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium sc-text-muted">
            <button
              type="button"
              onClick={() => navigateToCatalog('all')}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => navigateToCatalog('laptops')}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Laptops
            </button>
            <button
              type="button"
              onClick={() => navigateToCatalog('desktops')}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Desktops
            </button>
            <button
              type="button"
              onClick={() => navigateToCatalog('monitors')}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Monitors
            </button>
            <button
              type="button"
              onClick={() => navigateToCatalog('all', true)}
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Offers
            </button>
            {pcBuilderActive && (
              <button
                type="button"
                onClick={() => setRoute({ view: 'pc-builder' })}
                className="sc-text-primary font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                PC Builder
              </button>
            )}
            {repairBookingActive && (
              <button
                type="button"
                onClick={() => setRoute({ view: 'repair-booking' })}
                className="sc-text-primary font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Repair
              </button>
            )}
          </nav>

          {/* Zone 3: Account & Primary Cart Action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => (user ? setRoute({ view: 'account' }) : onOpenAuth('login'))}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium border sc-border rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">{user ? user.name.split(' ')[0] : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold sc-btn-primary whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Cart</span>
              <span className="font-mono tabular-nums">({totalCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="lg:hidden p-2 border sc-border rounded-lg"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t sc-border px-4 py-4 space-y-2 bg-white">
            <button
              type="button"
              onClick={() => navigateToCatalog('all')}
              className="block w-full text-left py-2 text-sm font-medium"
            >
              All Products
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigateToCatalog(c.slug)}
                className="block w-full text-left py-2 text-sm font-medium text-slate-700"
              >
                {c.name}
              </button>
            ))}
            {pcBuilderActive && (
              <button
                type="button"
                onClick={() => {
                  setRoute({ view: 'pc-builder' });
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left py-2 text-sm font-semibold sc-text-primary"
              >
                PC Builder
              </button>
            )}
            {repairBookingActive && (
              <button
                type="button"
                onClick={() => {
                  setRoute({ view: 'repair-booking' });
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left py-2 text-sm font-semibold sc-text-primary"
              >
                Repair Booking
              </button>
            )}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  isShopStaff
                    ? onOpenPortal('shop-admin')
                    : onOpenAuth(needsOwnerSetup ? 'claim_owner' : 'login');
                }}
                className="text-xs font-semibold sc-text-primary underline"
              >
                {isShopStaff ? 'Open Shop Admin Portal' : 'Owner / Staff Portal'}
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenPortal('platform-admin');
                  }}
                  className="text-xs font-semibold text-slate-700 underline"
                >
                  Platform Super-Admin
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {route.view === 'home' && visibleSections.map((sec) => renderHomepageSection(sec))}

        {route.view === 'catalog' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-display font-bold">
                  {dealsFilter
                    ? 'Active Store Offers'
                    : selectedCategory === 'all'
                    ? 'Hardware Catalogue'
                    : categories.find((c) => c.slug === selectedCategory)?.name || 'Catalogue'}
                </h1>
                <p className="text-sm sc-text-muted mt-1">
                  Showing {products.length} published product(s) from {config.branch.city} inventory
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 sc-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search laptop, RTX, SSD, SKU..."
                    className="w-full pl-9 pr-3 py-2 text-sm border sc-border rounded-lg bg-white"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="px-3 py-2 text-sm border sc-border rounded-lg bg-white"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="newest">Newest Arrivals</option>
                </select>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="sc-surface border p-4 flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold sc-text-muted">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filters
              </span>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 border sc-border rounded-md bg-white"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-3 py-1.5 border sc-border rounded-md bg-white"
              >
                <option value="all">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                <span>In Stock Only</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dealsFilter}
                  onChange={(e) => setDealsFilter(e.target.checked)}
                />
                <span>Active Offers</span>
              </label>

              {(selectedCategory !== 'all' || selectedBrand !== 'all' || searchQuery || inStockOnly || dealsFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedBrand('all');
                    setSearchQuery('');
                    setInStockOnly(false);
                    setDealsFilter(false);
                  }}
                  className="ml-auto font-semibold sc-text-primary hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>

            {loadingProducts ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-96 bg-slate-200/70 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="sc-surface border p-12 text-center space-y-2">
                <p className="text-base font-semibold">No matching products found</p>
                <p className="text-sm sc-text-muted">
                  Try clearing filters or searching for another brand or specification.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    onSelect={navigateToProduct}
                    onRequireAuth={() => onOpenAuth('login')}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {route.view === 'product' && (
          <ProductDetailView
            slug={route.slug}
            onBack={() => navigateToCatalog(selectedCategory)}
            onSelectProduct={navigateToProduct}
            onBuyNow={() => setRoute({ view: 'checkout' })}
            onRequireAuth={() => onOpenAuth('login')}
          />
        )}

        {route.view === 'checkout' && (
          <CheckoutView
            onBackToShop={() => setRoute({ view: 'home' })}
            onRequireAuth={() => onOpenAuth('login')}
            onOrderCompleted={() => loadProducts()}
          />
        )}

        {route.view === 'account' && (
          <CustomerAccountView
            onBack={() => setRoute({ view: 'home' })}
            onSelectProduct={navigateToProduct}
            onRequireAuth={() => onOpenAuth('login')}
          />
        )}

        {route.view === 'pc-builder' && pcBuilderActive && (
          <OptionalPcBuilderView onBack={() => setRoute({ view: 'home' })} />
        )}

        {route.view === 'repair-booking' && repairBookingActive && (
          <OptionalRepairBookingView onBack={() => setRoute({ view: 'home' })} />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="text-slate-300 mt-12" style={{ backgroundColor: 'var(--sc-secondary)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <img src={config.logoDarkUrl} alt={config.businessName} className="h-10 w-auto" />
            <p className="text-sm text-slate-300 max-w-sm leading-relaxed">{config.tagline}</p>
            <p className="text-xs text-slate-400">
              Main Branch: {config.branch.city}, {config.branch.state}, {config.branch.country}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <h3 className="text-sm font-display font-bold text-white mb-2">Shop Categories</h3>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigateToCatalog(c.slug)}
                className="block text-slate-300 hover:text-white"
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="md:col-span-4 space-y-2 text-xs">
            <h3 className="text-sm font-display font-bold text-white mb-2">Portals &amp; Policies</h3>
            <p className="text-slate-400 leading-relaxed">{config.policies.warrantyPolicy}</p>
            <div className="pt-3 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() =>
                  isShopStaff
                    ? onOpenPortal('shop-admin')
                    : onOpenAuth(needsOwnerSetup ? 'claim_owner' : 'login')
                }
                className="text-sky-300 hover:text-white underline font-medium"
              >
                Shop Admin Portal
              </button>
              <button
                type="button"
                onClick={() =>
                  isSuperAdmin
                    ? onOpenPortal('platform-admin')
                    : onOpenAuth(needsOwnerSetup ? 'claim_owner' : 'login')
                }
                className="text-sky-300 hover:text-white underline font-medium"
              >
                Platform Super-Admin
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 px-4 sm:px-6 text-xs text-slate-400">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} {config.businessName}. All rights reserved.</span>
            <span>Configuration-Driven Retail Commerce Platform</span>
          </div>
        </div>
      </footer>

      <CartDrawer onProceedToCheckout={() => setRoute({ view: 'checkout' })} />
    </div>
  );
};
