(() => {
    if (!["ramjicart.in", "www.ramjicart.in"].includes(location.hostname)) return;

    // The popular section can appear after a customer selects a location.
    const observer = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
            if (!isIntersecting || !target.offsetWidth) continue;
            observer.unobserve(target);
            if (target.hasAttribute("data-adsbygoogle-status")) continue;
            if (!document.querySelector('script[src*="/pagead/js/adsbygoogle.js"]')) {
                const loader = document.createElement("script");
                loader.async = true;
                loader.crossOrigin = "anonymous";
                loader.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + target.dataset.adClient;
                document.head.append(loader);
            }
            (window.adsbygoogle ||= []).push({});
        }
    }, {rootMargin: "200px 0px"});
    document.querySelectorAll(".home-banner ins").forEach(unit => observer.observe(unit));
})();
