(() => {
  const field = (path, label, type = 'text', help = '', extra = {}) => ({ path, label, type, help, ...extra });
  const lines = (path, label, help = 'Enter one item per line. Blank lines are ignored.') => field(path, label, 'textarea', help, { list: 'lines' });
  const section = (id, title, description, fields = [], collections = []) => ({ id, title, description, fields, collections });
  const collection = (path, title, description, fields, itemDefaults = {}, addLabel = 'Add item') => ({ path, title, description, fields, itemDefaults, addLabel });

  const themeLabels = {
    navy: 'Primary navy', navyDeep: 'Dark navy', gold: 'Gold accent', goldLight: 'Light gold accent',
    blue: 'Blue accent', paper: 'Page background', mist: 'Soft section background', mistDeep: 'Deeper soft background',
    ink: 'Main text', muted: 'Secondary text', line: 'Borders and dividers', white: 'White text'
  };
  const legalFields = (id, title) => [
    field(`legal.${id}.title`, `${title} heading`, 'text', `The heading shown at the top of the ${title.toLowerCase()} page.`, { required: true, max: 240 }),
    field(`legal.${id}.updated`, `${title} date or status`, 'text', `Optional effective date, revision date, or status text shown below the heading.`, { max: 200 }),
    lines(`legal.${id}.paragraphs`, `${title} paragraphs`, `Enter each ${title.toLowerCase()} paragraph on a separate line. Use reviewed legal language before publishing.`)
  ];

  window.MIDLOCH_ADMIN_SECTIONS = [
    section('brand', 'Brand, SEO & theme', 'Control the identity, search metadata, colors, and reusable images used across the site.', [
      field('brand.name', 'Brand name', 'text', 'The public name of the organization. This appears in the header, footer, and page titles.', { required: true, max: 120 }),
      field('brand.tagline', 'Brand tagline', 'text', 'A short phrase describing what the organization does.', { max: 300 }),
      field('brand.legalName', 'Legal name', 'text', 'The full legal entity name used in legal and copyright text.', { max: 200 }),
      field('brand.clientPortalLabel', 'Client portal label', 'text', 'The label shown for the client account link.', { max: 80 }),
      field('brand.clientPortalUrl', 'Client portal destination', 'text', 'A hash route such as #/dashboard or a secure HTTPS URL.', { max: 1000 }),
      field('brand.mark', 'Brand mark / logo', 'image', 'Upload a logo or paste an existing assets/ path or secure HTTPS image URL.'),
      field('seo.title', 'Browser page title', 'text', 'The default title shown in browser tabs and search results.', { required: true, max: 180 }),
      field('seo.description', 'Search description', 'textarea', 'A concise description used for search results and the page meta description.', { max: 500 }),
      ...Object.entries(themeLabels).map(([key, label]) => field(`theme.${key}`, label, 'color', `Choose the ${label.toLowerCase()} color used by the public layout.`)),
      field('images.hero', 'Default hero image', 'image', 'The fallback home hero image. The Home section can override it.'),
      field('images.building', 'Building icon', 'image', 'An optional building illustration used by home statistic cards.'),
      field('images.portfolio', 'Portfolio icon', 'image', 'An optional portfolio illustration used by value cards.'),
      field('images.money', 'Money icon', 'image', 'An optional money illustration used by value cards.')
    ]),

    section('home', 'Home page', 'Edit the home hero, introduction, track-record area, values, and closing call to action.', [
      field('home.heroTitle', 'Hero heading', 'text', 'The main headline at the top of the home page.', { required: true, max: 240 }),
      field('home.heroNote', 'Hero supporting text', 'text', 'A short line below the hero heading, such as a location or campaign label.', { max: 300 }),
      field('home.heroText', 'Legacy hero text', 'textarea', 'Optional older hero text field. New content should use Hero supporting text instead.', { max: 2000 }),
      field('home.heroImage', 'Home hero override', 'image', 'Optional image specific to the home hero. Leave blank to use the default hero image.'),
      field('home.introTitle', 'Introduction heading', 'text', 'The heading for the home page introduction.', { max: 240 }),
      lines('home.introParagraphs', 'Introduction paragraphs', 'Enter each introductory paragraph on a separate line.'),
      field('home.trackTitle', 'Track-record or process heading', 'text', 'The heading above the three home statistic or process cards.', { max: 240 }),
      field('home.asOf', 'Track-record date label', 'text', 'Optional date or status shown beside the track-record heading.', { max: 120 }),
      field('home.statsNote', 'Track-record footnote', 'textarea', 'Optional explanation or source note below the three cards.', { max: 1000 }),
      field('home.propertiesTitle', 'Featured properties heading', 'text', 'The heading above featured properties on the home page.', { max: 240 }),
      field('home.propertyTypeLabel', 'Property type label', 'text', 'The small label shown above each property type.', { max: 120 }),
      field('home.emptyProperties', 'Empty properties message', 'text', 'The message shown when no properties have been published.', { max: 500 }),
      field('home.approachTitle', 'Closing section heading', 'text', 'The heading in the final home page call-to-action section.', { max: 240 }),
      field('home.approachText', 'Closing section text', 'textarea', 'The explanatory text in the final home page call-to-action section.', { max: 2000 }),
      field('home.approachCta', 'Closing button label', 'text', 'The label for the final call-to-action link.', { max: 120 })
    ], [
      collection('home.stats', 'Home statistic or process cards', 'Add up to three cards for track record, process, or other home-page highlights.', [
        field('label', 'Card label', 'text', 'The short label above the card value.', { required: true, max: 160 }),
        field('value', 'Card value', 'text', 'The large value or step number displayed in the card.', { required: true, max: 120 }),
        field('description', 'Card description', 'textarea', 'A short explanation of the card value.', { max: 1000 }),
        field('footnote', 'Card footnote', 'textarea', 'Optional smaller print or source note for this card.', { max: 1000 }),
        field('icon', 'Icon key', 'text', 'Optional icon key: building, portfolio, money, or leave blank.', { max: 80 })
      ], { label: '', value: '', description: '', footnote: '', icon: '' }, 'Add home card'),
      collection('home.values', 'Home value cards', 'Describe the principles or benefits visitors should understand.', [
        field('title', 'Value title', 'text', 'The heading for this value card.', { required: true, max: 160 }),
        lines('bullets', 'Value bullets', 'Enter one benefit or supporting point per line.'),
        field('icon', 'Icon key', 'text', 'Optional icon key: building, portfolio, money, or leave blank.', { max: 80 })
      ], { title: '', bullets: [], icon: '' }, 'Add value card')
    ]),

    section('offerings', 'Investment offerings', 'Edit the offering introduction, sample plans, terms, and disclaimer. Keep all sample figures clearly labeled until approved.', [
      field('offeringsIntro.eyebrow', 'Offerings eyebrow', 'text', 'The small label above the offerings page heading.', { max: 160 }),
      field('offeringsIntro.title', 'Offerings page heading', 'text', 'The main heading for the offerings page.', { required: true, max: 240 }),
      field('offeringsIntro.description', 'Offerings introduction', 'textarea', 'The explanatory text shown above the offering cards.', { max: 2000 }),
      field('offeringsIntro.returnLabel', 'Return label', 'text', 'The label used for the illustrative return range.', { max: 120 }),
      field('offeringsIntro.holdLabel', 'Hold-period label', 'text', 'The label used for the expected holding period.', { max: 120 }),
      field('offeringsIntro.planWindowLabel', 'Plan window label', 'text', 'The label shown when an offering has a start or end date.', { max: 120 }),
      field('offeringsIntro.startLabel', 'Plan start label', 'text', 'The label shown before an offering start date.', { max: 120 }),
      field('offeringsIntro.endLabel', 'Plan end label', 'text', 'The label shown before an offering end date.', { max: 120 }),
      field('offeringsIntro.minimumLabel', 'Minimum label', 'text', 'The label used for the minimum investment amount.', { max: 120 }),
      field('offeringsIntro.learnMoreLabel', 'Learn-more label', 'text', 'Optional label for an offering details link.', { max: 120 }),
      field('offeringsDisclaimer', 'Offerings disclaimer', 'textarea', 'The required caution shown below the offering cards. Review this before publishing.', { required: true, max: 2000 })
    ], [
      collection('offerings', 'Offering plans', 'Each plan appears as a card and can be selected by registered investors.', [
        field('id', 'Stable plan ID', 'text', 'A unique identifier used by investment requests. Do not change it after requests exist.', { required: true, max: 80 }),
        field('name', 'Plan name', 'text', 'The public name of the offering.', { required: true, max: 160 }),
        field('location', 'Location', 'text', 'The market or geography associated with the plan.', { max: 160 }),
        field('type', 'Property or plan type', 'text', 'The property type or strategy label.', { max: 120 }),
        field('description', 'Plan description', 'textarea', 'A clear description of the sample plan and its purpose.', { max: 2000 }),
        field('irr', 'Illustrative return label', 'text', 'Optional text such as “Illustrative range”. Leave numeric low/high fields blank when using this label.', { max: 120 }),
        field('irrLow', 'Illustrative return low (%)', 'number', 'Optional numeric lower return bound. Leave blank if you use the return label instead.', { min: 0, max: 100, step: 0.1 }),
        field('irrHigh', 'Illustrative return high (%)', 'number', 'Optional numeric upper return bound. Leave blank if you use the return label instead.', { min: 0, max: 100, step: 0.1 }),
        field('years', 'Target holding period (years)', 'number', 'The illustrative number of years the plan is expected to be held.', { required: true, min: 1, max: 50, step: 1 }),
        field('minimum', 'Minimum investment (USD)', 'number', 'The minimum amount accepted by the investment request form.', { required: true, min: 1000, max: 100000000, step: 1000 }),
        field('startDate', 'Plan start date', 'datetime-local', 'Optional illustrative start date and time.', { max: 80 }),
        field('endDate', 'Plan end date', 'datetime-local', 'Optional illustrative end date and time.', { max: 80 }),
        field('url', 'Plan details URL', 'text', 'Optional secure HTTPS details page. Leave blank for now.', { max: 1000 })
      ], { id: '', name: '', location: '', type: '', description: '', irr: 'Illustrative', irrLow: '', irrHigh: '', years: 5, minimum: 25000, startDate: '', endDate: '', url: '' }, 'Add offering')
    ]),

    section('portfolio', 'Properties & portfolio', 'Manage the property cards shown on the home and portfolio pages.', [
      field('home.propertiesTitle', 'Portfolio features heading', 'text', 'The heading used for featured properties on the home page.', { max: 240 })
    ], [
      collection('properties', 'Properties', 'Add property cards with a local or uploaded image and clear sample details.', [
        field('id', 'Stable property ID', 'text', 'A unique identifier used in property links. Do not change it after publishing links.', { required: true, max: 80 }),
        field('name', 'Property name', 'text', 'The public name of the property.', { required: true, max: 180 }),
        field('location', 'Location', 'text', 'The city, state, or region shown on the property card.', { max: 180 }),
        field('type', 'Property type', 'text', 'The property category, such as Multifamily or Retail.', { max: 120 }),
        field('image', 'Property image', 'image', 'Upload a property photo or paste an existing assets/ path or secure HTTPS URL.'),
        field('description', 'Property description', 'textarea', 'A clear description of the property and its investment rationale.', { max: 4000 }),
        lines('details', 'Property details', 'Enter one fact per line, such as year built, unit count, or property size.'),
        field('url', 'Original listing URL', 'text', 'Optional secure HTTPS link to an approved original listing.', { max: 1000 }),
        field('urlLabel', 'Listing link label', 'text', 'The label for the optional original listing link.', { max: 120 })
      ], { id: '', name: '', location: '', type: '', image: '', description: '', details: [], url: '', urlLabel: 'View details' }, 'Add property')
    ]),

    section('about', 'About, team & partners', 'Edit the company story and optional team and partner profiles.', [
      field('about.eyebrow', 'About eyebrow', 'text', 'The small label above the about page heading.', { max: 160 }),
      field('about.title', 'About page heading', 'text', 'The main heading for the about page.', { required: true, max: 240 }),
      field('about.description', 'About page introduction', 'textarea', 'A short introduction to the company and its approach.', { max: 2000 }),
      lines('about.paragraphs', 'About paragraphs', 'Enter each company story paragraph on a separate line.'),
      field('team.eyebrow', 'Team eyebrow', 'text', 'The small label above the team profiles.', { max: 160 }),
      field('team.title', 'Team heading', 'text', 'The heading above approved team profiles.', { max: 240 }),
      field('team.description', 'Team introduction', 'textarea', 'The explanation shown above team profiles.', { max: 1000 }),
      field('partners.eyebrow', 'Partners eyebrow', 'text', 'The small label above the partner logos.', { max: 160 }),
      field('partners.title', 'Partners heading', 'text', 'The heading above approved partner logos.', { max: 240 }),
      field('partners.description', 'Partners introduction', 'textarea', 'The explanation shown above partner logos.', { max: 1000 })
    ], [
      collection('team.items', 'Team profiles', 'Optional approved team profiles. Leave the list empty until profiles are ready.', [
        field('name', 'Team member name', 'text', 'The name shown on the team profile.', { required: true, max: 160 }),
        field('role', 'Role', 'text', 'The team member’s role or title.', { max: 180 }),
        field('bio', 'Biography', 'textarea', 'A short approved biography.', { max: 2000 }),
        field('image', 'Profile photo', 'image', 'Upload an approved profile photo or paste a secure image URL.')
      ], { name: '', role: '', bio: '', image: '' }, 'Add team member'),
      collection('partners.items', 'Partners', 'Optional approved partner names, logos, and links.', [
        field('name', 'Partner name', 'text', 'The name shown for the partner.', { required: true, max: 160 }),
        field('url', 'Partner website', 'text', 'An optional secure HTTPS partner website.', { max: 1000 }),
        field('logo', 'Partner logo', 'image', 'Upload an approved logo or leave blank to show the partner name.')
      ], { name: '', url: '', logo: '' }, 'Add partner')
    ]),

    section('contact', 'Contact & inquiry form', 'Edit contact details, office links, social links, and the labels used by the inquiry form.', [
      field('contact.eyebrow', 'Contact eyebrow', 'text', 'The small label above the contact page heading.', { max: 160 }),
      field('contact.title', 'Contact page heading', 'text', 'The main heading for the contact page.', { required: true, max: 240 }),
      field('contact.description', 'Contact introduction', 'textarea', 'The introductory text shown beside the inquiry form.', { max: 2000 }),
      field('contact.phone', 'Phone number', 'text', 'The public phone number visitors can call.', { max: 80 }),
      field('contact.email', 'Contact email', 'text', 'The public email address visitors can use.', { max: 254 }),
      field('contact.form.nameLabel', 'Name field label', 'text', 'The label for the inquiry name input.', { max: 120 }),
      field('contact.form.emailLabel', 'Email field label', 'text', 'The label for the inquiry email input.', { max: 120 }),
      field('contact.form.messageLabel', 'Message field label', 'text', 'The label for the inquiry message input.', { max: 120 }),
      field('contact.form.submitLabel', 'Submit button label', 'text', 'The label for the inquiry submit button.', { max: 120 }),
      field('contact.form.confirmation', 'Confirmation message', 'textarea', 'The message shown after an inquiry is received.', { max: 1000 })
    ], [
      collection('contact.locations', 'Office locations', 'Optional office labels and approved map or contact links.', [
        field('label', 'Location label', 'text', 'The office or city label.', { required: true, max: 120 }),
        field('url', 'Location link', 'text', 'An optional secure HTTPS location or contact link.', { max: 1000 })
      ], { label: '', url: '' }, 'Add location'),
      collection('contact.social', 'Social links', 'Optional approved social media links.', [
        field('label', 'Network label', 'text', 'The social network name.', { required: true, max: 120 }),
        field('url', 'Social URL', 'text', 'A secure HTTPS link to the approved profile.', { max: 1000 })
      ], { label: '', url: '' }, 'Add social link')
    ]),

    section('resources', 'Investor resources & FAQ', 'Manage optional investor comments and frequently asked questions.', [
      field('investors.eyebrow', 'Investor resources eyebrow', 'text', 'The small label above the investor resources heading.', { max: 160 }),
      field('investors.title', 'Investor resources heading', 'text', 'The main heading for the investor resources page.', { required: true, max: 240 }),
      field('investors.description', 'Investor resources introduction', 'textarea', 'The introduction shown above investor comments.', { max: 2000 }),
      field('investors.caveat', 'Investor publishing note', 'textarea', 'A note reminding editors to use only approved comments and photography.', { max: 1000 }),
      field('faq.eyebrow', 'FAQ eyebrow', 'text', 'The small label above the FAQ heading.', { max: 160 }),
      field('faq.title', 'FAQ heading', 'text', 'The main heading for the frequently asked questions page.', { required: true, max: 240 }),
      field('faq.description', 'FAQ introduction', 'textarea', 'The introduction shown above the questions.', { max: 2000 })
    ], [
      collection('investors.items', 'Investor comments', 'Optional approved investor comments. Do not publish comments without consent.', [
        field('name', 'Investor name', 'text', 'The name shown with the comment.', { required: true, max: 160 }),
        field('role', 'Investor role or label', 'text', 'An optional role or description shown below the name.', { max: 180 }),
        field('quote', 'Approved comment', 'textarea', 'The approved comment or testimonial.', { required: true, max: 2000 }),
        field('image', 'Investor photo', 'image', 'Upload an approved photo or leave blank.')
      ], { name: '', role: '', quote: '', image: '' }, 'Add investor comment'),
      collection('faq.items', 'Frequently asked questions', 'Add clear questions and answers for visitors.', [
        field('question', 'Question', 'text', 'The question shown in the FAQ accordion.', { required: true, max: 300 }),
        field('answer', 'Answer', 'textarea', 'The answer shown when the question is opened.', { required: true, max: 3000 })
      ], { question: '', answer: '' }, 'Add question')
    ]),

    section('pages', 'Pages, legal & navigation', 'Control page visibility and navigation, add custom pages, and edit legal content and not-found text.', [
      field('notFound.title', 'Not-found heading', 'text', 'The heading shown when a visitor requests an unknown page.', { required: true, max: 240 }),
      field('notFound.text', 'Not-found message', 'textarea', 'The explanatory message on the not-found page.', { max: 1000 }),
      field('notFound.linkLabel', 'Not-found link label', 'text', 'The label for the link back to a useful page.', { max: 120 }),
      field('legal.copyright', 'Copyright line', 'text', 'The copyright text shown in the footer.', { max: 300 }),
      field('legal.disclaimer', 'Footer disclaimer', 'textarea', 'The short disclaimer shown in the footer. Review before publishing.', { max: 2000 }),
      field('legal.poweredBy', 'Powered-by line', 'text', 'Optional attribution shown at the bottom of the footer.', { max: 300 }),
      ...legalFields('privacy', 'Privacy Policy'),
      ...legalFields('terms', 'Terms of Use'),
      ...legalFields('disclosure', 'Disclaimer')
    ], [
      collection('pages', 'Navigation and custom pages', 'Choose which pages appear in navigation and the footer. Custom pages use the paragraphs and optional call-to-action below.', [
        field('id', 'Stable page ID', 'text', 'A unique identifier for the page. Changing it can break existing links.', { required: true, max: 80 }),
        field('label', 'Navigation label', 'text', 'The label shown in navigation or footer links.', { required: true, max: 100 }),
        field('route', 'Page route', 'text', 'A hash-compatible route beginning with /, such as /about or /resources.', { required: true, max: 240 }),
        field('visible', 'Visible publicly', 'checkbox', 'When enabled, the page can be opened by visitors.'),
        field('nav', 'Show in main navigation', 'checkbox', 'When enabled, the page appears in the main navigation if it is visible.'),
        field('footer', 'Show in footer', 'checkbox', 'When enabled, the page appears in the footer if it is visible.'),
        field('eyebrow', 'Page eyebrow', 'text', 'The small label above a custom page heading.', { max: 160 }),
        field('title', 'Page heading', 'text', 'The main heading for a custom page.', { max: 240 }),
        field('description', 'Page introduction', 'textarea', 'The introductory text for a custom page.', { max: 1000 }),
        lines('paragraphs', 'Custom page paragraphs', 'For custom pages, enter each paragraph on a separate line.'),
        field('ctaLabel', 'Custom page button label', 'text', 'Optional label for a call-to-action button on a custom page.', { max: 120 }),
        field('ctaUrl', 'Custom page button URL', 'text', 'Optional hash route or secure HTTPS URL for the call-to-action button.', { max: 1000 })
      ], { id: '', label: '', route: '/custom', visible: true, nav: false, footer: true, eyebrow: '', title: '', description: '', paragraphs: [], ctaLabel: '', ctaUrl: '' }, 'Add custom page')
    ]),

    section('portal', 'Client portal text', 'Edit labels used by the client dashboard and investment amounts. These settings do not change account security.', [
      field('calculator.currency', 'Currency symbol', 'text', 'The symbol used to format investment and illustrative amounts, such as $ or £.', { max: 10 }),
      field('dashboard.eyebrow', 'Dashboard eyebrow', 'text', 'The small label above the client dashboard heading.', { max: 160 }),
      field('dashboard.title', 'Dashboard heading', 'text', 'The main heading for the client dashboard.', { max: 240 }),
      field('dashboard.description', 'Dashboard introduction', 'textarea', 'The explanation shown on the client dashboard.', { max: 2000 }),
      field('dashboard.statsTitle', 'Dashboard statistics heading', 'text', 'The heading for dashboard summary statistics.', { max: 240 }),
      field('dashboard.chartTitle', 'Dashboard activity heading', 'text', 'The heading for the account activity panel.', { max: 240 }),
      field('dashboard.chartNote', 'Dashboard activity note', 'textarea', 'The explanation shown below the account activity heading.', { max: 1000 })
    ])
  ];
})();
