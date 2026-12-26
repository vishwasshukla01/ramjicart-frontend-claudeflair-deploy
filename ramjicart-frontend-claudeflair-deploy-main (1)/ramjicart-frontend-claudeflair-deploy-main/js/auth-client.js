(function() {
    const GOOGLE_LOGIN_REDIRECT_ROLE = "ramjicart.googleLoginRedirectRole";
    let configPromise;
    let firebasePromise;
    let firebaseApp;
    let firebaseAuth;
    let firebaseMethods;
    let firebaseSdkVersion;

    function csrfToken() {
        const cookie = document.cookie.split("; ")
            .find(function(value) { return value.startsWith("csrftoken="); });
        return cookie
            ? decodeURIComponent(cookie.split("=").slice(1).join("="))
            : "";
    }

    function request(path, method, payload) {
        const options = { method: method, credentials: "same-origin" };
        const headers = {};
        if (method !== "GET") headers["X-CSRFToken"] = csrfToken();
        if (payload !== undefined) {
            headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(payload);
        }
        options.headers = headers;
        return fetch(path, options);
    }

    function clientConfig() {
        if (!configPromise) {
            configPromise = fetch("/api/config/public", { credentials: "same-origin" })
                .then(function(response) {
                    if (!response.ok) throw new Error("Could not load sign-in configuration.");
                    return response.json();
                }).catch(error => { configPromise = null; throw error; });
        }
        return configPromise;
    }

    async function getFirebase() {
        if (!firebasePromise) {
            firebasePromise = clientConfig().then(async function(config) {
                if (!config || !config.firebaseEnabled || !config.firebase) {
                    throw new Error("Firebase sign-in is not enabled.");
                }
                const firebaseConfig = config.firebase;
                const requiredConfigKeys = ["apiKey", "authDomain", "projectId", "appId"];
                if (typeof firebaseConfig !== "object" || Array.isArray(firebaseConfig)
                        || requiredConfigKeys.some(function(key) {
                            return typeof firebaseConfig[key] !== "string"
                                || !firebaseConfig[key].trim();
                        })) {
                    throw new Error("Firebase sign-in configuration is invalid.");
                }
                const version = encodeURIComponent(config.firebaseSdkVersion || "13.1.0");
                firebaseSdkVersion = config.firebaseSdkVersion || "13.1.0";
                const appSdk = await import(
                    "https://www.gstatic.com/firebasejs/" + version + "/firebase-app.js"
                );
                const authSdk = await import(
                    "https://www.gstatic.com/firebasejs/" + version + "/firebase-auth.js"
                );
                let app;
                if (appSdk.getApps().length) {
                    app = appSdk.getApp();
                } else {
                    console.log(
                        "Firebase config keys and apiKey length:",
                        Object.keys(firebaseConfig),
                        firebaseConfig.apiKey.length
                    );
                    app = appSdk.initializeApp(firebaseConfig);
                }
                firebaseApp = app;
                firebaseAuth = authSdk.getAuth(app);
                firebaseMethods = authSdk;
                return firebaseAuth;
            }).catch(function(error) {
                firebasePromise = null;
                throw error;
            });
        }
        await firebasePromise;
        return { auth: firebaseAuth, methods: firebaseMethods, app: firebaseApp };
    }

    async function firebaseRegistration(profile, endpoint, email, password, displayName) {
        const firebase = await getFirebase();
        let credential;
        try {
            credential = await firebase.methods.createUserWithEmailAndPassword(
                firebase.auth, email, password
            );
        } catch (error) {
            if (error.code !== "auth/email-already-in-use") throw error;
            credential = await firebase.methods.signInWithEmailAndPassword(
                firebase.auth, email, password
            );
        }
        if (displayName && !credential.user.displayName) {
            await firebase.methods.updateProfile(credential.user, { displayName: displayName });
        }
        if (!credential.user.emailVerified) {
            await firebase.methods.sendEmailVerification(credential.user);
        }
        const payload = Object.assign({}, profile, {
            email: email,
            firebaseIdToken: await credential.user.getIdToken()
        });
        // The backend stores the verified Firebase UID and role profile; it never needs the password.
        delete payload.password;
        const response = await request(endpoint, "POST", payload);
        const result = await response.clone().json().catch(function() { return {}; });
        if (response.ok) {
            await firebase.methods.signOut(firebase.auth);
            result.message = (result.message || "Account created.")
                + " Check your email and verify it before signing in.";
        } else {
            // Keep the Firebase identity so the user can retry registration after fixing the reported issue.
            result.message = (result.message || "Registration failed.")
                + " If this email already has a profile, verify it and sign in with the same email to link your account.";
            return new Response(JSON.stringify(result), {
                status: response.status,
                headers: { "Content-Type": "application/json" }
            });
        }
        return new Response(JSON.stringify(result), {
            status: response.status,
            headers: { "Content-Type": "application/json" }
        });
    }

    async function login(credentials) {
        const config = await clientConfig();
        if (!config.firebaseEnabled) return request("/api/auth/login", "POST", credentials);
        const firebase = await getFirebase();
        let credential;
        try {
            credential = await firebase.methods.signInWithEmailAndPassword(
                firebase.auth,
                String(credentials.email || "").trim(),
                String(credentials.password || "")
            );
        } catch (error) {
            // Older accounts were created in Django before Firebase was enabled.
            // The server only accepts this fallback for accounts not linked to Firebase.
            if (error.code === "auth/invalid-credential") {
                return request("/api/auth/login", "POST", credentials);
            }
            throw error;
        }
        const response = await request("/api/auth/login", "POST", {
            firebaseIdToken: await credential.user.getIdToken(true),
            expectedRole: credentials.expectedRole || ""
        });
        if (!response.ok) await firebase.methods.signOut(firebase.auth);
        return response;
    }

    async function startGoogleSignIn() {
        const firebase = await getFirebase();
        const provider = new firebase.methods.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const credential = await firebase.methods.signInWithPopup(firebase.auth, provider);
        return {
            hasPassword: credential.user.providerData.some(p => p.providerId === "password"),
            email: credential.user.email || "",
            displayName: credential.user.displayName || "",
            firebaseIdToken: await credential.user.getIdToken(true)
        };
    }

    async function currentGoogleIdentity() {
        const firebase = await getFirebase();
        await firebase.auth.authStateReady();
        const user = firebase.auth.currentUser;
        if (!user || !user.email) return null;
        return {
            hasPassword: user.providerData.some(p => p.providerId === "password"),
            email: user.email,
            displayName: user.displayName || "",
            firebaseIdToken: await user.getIdToken(true)
        };
    }

    async function loginWithGoogle(expectedRole) {
        const firebase = await getFirebase();
        const provider = new firebase.methods.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        let credential;
        try {
            credential = await firebase.methods.signInWithPopup(firebase.auth, provider);
        } catch (error) {
            if (error.code !== "auth/popup-blocked") throw error;
            throw new Error("Allow popups and open Ramjicart in Chrome or Safari to continue with Google.");
        }
        return completeGoogleLogin(credential, expectedRole);
    }

    async function completeGoogleLogin(credential, expectedRole) {
        const response = await request("/api/auth/login", "POST", {
            firebaseIdToken: await credential.user.getIdToken(true),
            expectedRole: expectedRole || ""
        });
        return response;
    }

    async function completeGoogleRedirectLogin() {
        const expectedRole = sessionStorage.getItem(GOOGLE_LOGIN_REDIRECT_ROLE);
        if (!expectedRole) return null;
        const firebase = await getFirebase();
        try {
            const credential = await firebase.methods.getRedirectResult(firebase.auth);
            if (!credential) throw new Error("Google sign-in didn’t finish. Tap Google again to retry.");
            return completeGoogleLogin(credential, expectedRole);
        } finally {
            sessionStorage.removeItem(GOOGLE_LOGIN_REDIRECT_ROLE);
        }
    }

    async function registerWithGoogle(endpoint, profile, identity) {
        if (!identity || !identity.firebaseIdToken) {
            throw new Error("Continue with Google before submitting this form.");
        }
        const firebase = await getFirebase();
        const currentUser = firebase.auth.currentUser;
        if (!currentUser || String(currentUser.email || "").toLowerCase()
                !== String(identity.email || "").toLowerCase()) {
            throw new Error("Your Google session changed. Continue with Google again.");
        }
        if (profile.password) {
            if (profile.password.length < 8) throw new Error("Use at least 8 characters.");
            if (!currentUser.emailVerified) throw new Error("Verify your email first.");
            if (currentUser.providerData.some(p => p.providerId === "password")) {
                throw new Error("Password already set. Reconnect Google to continue without changing it.");
            }
            const passwordCredential = firebase.methods.EmailAuthProvider.credential(currentUser.email, profile.password);
            await firebase.methods.linkWithCredential(currentUser, passwordCredential);
        }
        const registrationPayload = Object.assign({}, profile, {
            email: currentUser.email,
            firebaseIdToken: await currentUser.getIdToken(true)
        });
        delete registrationPayload.password;
        if (endpoint === "/api/auth/register") {
            registrationPayload.loginImmediately = true;
        }
        const response = await request(endpoint, "POST", registrationPayload);
        return response;
    }

    async function logout() {
        const response = await request("/api/auth/logout", "POST", {
            pushToken: localStorage.getItem("ramjicart.push.device")
        });
        if (response.ok) localStorage.removeItem("ramjicart.push.device");
        const config = await clientConfig().catch(function() { return null; });
        if (config && config.firebaseEnabled) {
            const firebase = await getFirebase();
            await firebase.methods.signOut(firebase.auth);
        }
        return response;
    }

    async function sendPasswordResetEmail(email) {
        const config = await clientConfig();
        if (!config.firebaseEnabled) {
            throw new Error("Firebase password reset is not enabled. Please contact support.");
        }
        const firebase = await getFirebase();
        return firebase.methods.sendPasswordResetEmail(
            firebase.auth,
            String(email || "").trim()
        );
    }

    function prepareSignIn() {
        if (document.querySelector("#googleLoginButton, #googleRegisterButton")) getFirebase().catch(() => {});
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prepareSignIn);
    else prepareSignIn();

    window.RamjicartAuth = Object.freeze({
        currentUser: function() {
            return request("/api/auth/me", "GET");
        },
        clientConfig,
        customerPost: (path, body) => request(path, "POST", body),
        login: login,
        startGoogleSignIn: startGoogleSignIn,
        currentGoogleIdentity: currentGoogleIdentity,
        loginWithGoogle: loginWithGoogle,
        completeGoogleRedirectLogin: completeGoogleRedirectLogin,
        logout: logout,
        sendPasswordResetEmail: sendPasswordResetEmail,
        registerCustomer: async function(profile, googleIdentity) {
            if (googleIdentity) return registerWithGoogle("/api/auth/register", profile, googleIdentity);
            const config = await clientConfig();
            if (!config.firebaseEnabled) return request("/api/auth/register", "POST", profile);
            return firebaseRegistration(
                profile, "/api/auth/register", profile.email, profile.password, profile.fullname
            );
        },
        registerRestaurant: async function(profile, googleIdentity) {
            if (googleIdentity) return registerWithGoogle("/api/restaurant/register", profile, googleIdentity);
            const config = await clientConfig();
            if (!config.firebaseEnabled) return request("/api/restaurant/register", "POST", profile);
            return firebaseRegistration(
                profile, "/api/restaurant/register", profile.email,
                profile.password, profile.ownerName
            );
        },
        registerDeliveryPartner: async function(profile, googleIdentity) {
            if (googleIdentity) return registerWithGoogle("/api/delivery/register", profile, googleIdentity);
            const config = await clientConfig();
            if (!config.firebaseEnabled) return request("/api/delivery/register", "POST", profile);
            return firebaseRegistration(
                profile, "/api/delivery/register", profile.email,
                profile.password, profile.name
            );
        }
    });

})();
