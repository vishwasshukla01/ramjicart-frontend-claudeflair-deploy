(() => {
    const list = document.querySelector('#orders');
    const message = document.querySelector('#orderMessage');
    const filters = document.querySelector('#orderActions');
    const login = document.querySelector('#signIn');
    const retry = document.querySelector('#retry');
    const prices = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'});
    let orders = [], selected = 0, request = 0;
    function element(tag, text, className) {
        const node = document.createElement(tag);
        node.textContent = text;
        node.className = className;
        return node;
    }
    let preparing = false;
    async function reorder(order, button, notice) {
        if (preparing) return;
        preparing = true;
        const version = request;
        notice.textContent = '';
        button.textContent = 'Checking menu…';
        const controls = document.querySelectorAll('#orders button, #orderActions button');
        controls.forEach(control => control.disabled = true);
        try {
            const snapshot = JSON.stringify(RamjicartCart.items());
            const response = await fetch('/api/customer/orders/' + encodeURIComponent(order.id) + '/reorder', {
                cache: 'no-store'
            });
            const data = await response.json();
            if (version !== request || !button.isConnected) return;
            if (!response.ok) throw Error(data.detail || data.message || 'Please check the menu and try again.');
            if (!Array.isArray(data.items) || !data.items.length) throw Error('No items available.');
            const reasons = [];
            if (data.priceChanged) {
                const total = data.items.reduce((sum, item) => sum + Math.round(item.price * item.quantity * 100), 0);
                reasons.push('Prices have changed. New item subtotal before fees is ' + prices.format(total / 100) + '.');
            }
            if (snapshot !== '[]') reasons.push('Replace your current cart with this order?');
            if (reasons.length && !window.confirm(reasons.join(' ') + ' Continue to checkout?')) return;
            RamjicartCart.replaceFromOrder(data.items, snapshot);
            window.location.assign('checkout.html');
        } catch (error) {
            notice.textContent = error.message || 'Could not prepare this order. Try again.';
        } finally {
            preparing = false;
            controls.forEach(control => control.disabled = false);
            button.textContent = 'Order Again';
        }
    }

    function render() {
        list.replaceChildren();
        const past = order => /completed|delivered|cancelled|canceled|rejected|payment failed|refunded|collected|expired/i.test(order.status);
        const matches = orders.filter(order => !selected || past(order) === (selected === 2));
        message.textContent = matches.length ? '' : selected ? 'No orders in this group.' : 'Your orders will appear here after checkout.';
        [...filters.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
        for (const order of matches) {
            const card = document.createElement('article');
            const header = document.createElement('div');
            header.append(element('h2', order.restaurantName, 'shop'),
                element('span', order.status, past(order) ? 'past' : 'active'));
            const meta = ['#' + order.orderNumber, order.createdAt, order.orderType, order.deliveryOptionName, order.deliveryTimeText];
            const items = (order.items || []).map(item => item.quantity + ' × ' + item.name);
            const bottom = document.createElement('div');
            const link = element('a', past(order) ? 'View details →' : 'Track order →', 'details');
            link.href = 'orderpage.html?id=' + encodeURIComponent(order.id);
            bottom.append(element('strong', prices.format(order.total), 'price'), link);
            card.append(header, element('p', meta.filter(Boolean).join(' · '), 'meta'),
                element('p', items.join(', '), 'items'), bottom);
            if (order.status === 'Completed' && items.length) {
                const button = element('button', 'Order Again', 'reorder');
                button.type = 'button';
                const notice = element('p', '', 'reorder-message');
                notice.setAttribute('role', 'status');
                button.onclick = () => reorder(order, button, notice);
                bottom.className = 'order-bottom';
                bottom.append(button, notice);
            }
            list.append(card);
        }
    }
    async function load() {
        const id = ++request;
        pageMore(list);
        list.replaceChildren();
        orders = [];
        login.hidden = filters.hidden = retry.hidden = true;
        message.textContent = 'Loading orders…';
        try {
            const me = await fetch('/api/auth/me', {cache:'no-store'});
            if (id !== request) return;
            if (me.status === 401) {
                message.textContent = 'Sign in to track your orders and see your history.';
                login.hidden = false;
                return;
            }
            if (!me.ok) throw Error();
            await historyPage(1, id);
        } catch {
            if (id !== request) return;
            message.textContent = 'Could not load your orders.';
            retry.hidden = false;
        }
    }
    async function historyPage(page, id) {
        try {
            const group = ['all','active','past'][selected];
            const response = await fetch('/api/customer/orders/history?page=' + page + '&group=' + group, {cache:'no-store'});
            const data = await response.json();
            if (id !== request) return;
            if (!response.ok || !Array.isArray(data.orders)) throw Error();
            orders = pageAppend(orders, data.orders);
            filters.hidden = !orders.length && selected === 0;
            pageMore(list, data.nextPage, next => historyPage(next, id), false);
            render();
        } catch {
            if (page > 1) return false;
            if (id !== request) return;
            message.textContent = 'Could not load your orders.';
            retry.hidden = false;
        }
    }
    [...filters.children].forEach((button, i) => button.onclick = () => { selected = i; load(); });
    retry.onclick = load;
    window.addEventListener('pageshow', load);
    window.addEventListener('pagehide', () => { request++; orders = []; list.replaceChildren(); });
    window.addEventListener('storage', e => { if (e.key === RamjicartAPI.sessionKey) load(); });
})();
