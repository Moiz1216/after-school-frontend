// ===============================================================
//  After-School Lessons - Vue.js front end (CST3144)
// ===============================================================

// Address of the Express.js server.
// On your laptop it uses localhost; on GitHub Pages it uses render.com.
// render.com address of the back end (includes the student number).
const API_URL = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? "http://localhost:3000"
    : "https://m01039431-after-school-cw.onrender.com";

const { createApp } = Vue;

const app = createApp({
    data() {
        return {
            sitename: "After-School Lessons",
            lessons: [],          // lessons shown on the page (from the server)
            teachers: [],         // all teachers (from the server)
            cart: [],             // one entry per space added to the cart
            showLessons: true,    // true = lessons page, false = cart page
            sortAttribute: "topic",
            sortOrder: "asc",
            searchText: "",
            selectedTeacher: "",
            order: { name: "", phone: "" },
            orderMessage: "",
            errorMessage: ""
        };
    },

    // created() runs once when the app starts
    created() {
        this.getLessons();
        this.getTeachers();
    },

    computed: {
        // Sorts a COPY of the lessons by the chosen attribute and order
        sortedLessons() {
            let attribute = this.sortAttribute;
            let direction = this.sortOrder === "asc" ? 1 : -1;
            let vm = this;

            return this.lessons.slice().sort(function (a, b) {
                // for "space" we sort by the spaces that are left right now
                let valueA = attribute === "space" ? vm.spacesLeft(a) : a[attribute];
                let valueB = attribute === "space" ? vm.spacesLeft(b) : b[attribute];

                if (valueA > valueB) return 1 * direction;
                if (valueA < valueB) return -1 * direction;
                return 0;
            });
        },

        // Name: letters (and spaces) only - checked with a regular expression
        nameIsValid() {
            return /^[A-Za-z ]+$/.test(this.order.name);
        },

        // Phone: numbers only - checked with a regular expression
        phoneIsValid() {
            return /^[0-9]+$/.test(this.order.phone);
        },

        canCheckout() {
            return this.nameIsValid && this.phoneIsValid && this.cart.length > 0;
        },

        cartTotal() {
            let total = 0;
            for (let i = 0; i < this.cart.length; i++) {
                total = total + this.cart[i].price;
            }
            return total;
        }
    },

    methods: {
        // ---------- fetch: GET all lessons ----------
        getLessons() {
            fetch(API_URL + "/lessons")
                .then(function (response) {
                    return response.json();
                })
                .then((data) => {
                    this.lessons = data;
                    this.errorMessage = "";
                })
                .catch((error) => {
                    console.log(error);
                    this.errorMessage = "Could not load lessons from the server.";
                });
        },

        // ---------- fetch: GET search results (search is done by the server) ----------
        searchLessons() {
            this.selectedTeacher = "";
            let url = API_URL + "/search?q=" + encodeURIComponent(this.searchText);

            fetch(url)
                .then(function (response) {
                    return response.json();
                })
                .then((data) => {
                    this.lessons = data;
                })
                .catch(function (error) {
                    console.log(error);
                });
        },

        // ---------- fetch: GET all teachers ----------
        getTeachers() {
            fetch(API_URL + "/teachers")
                .then(function (response) {
                    return response.json();
                })
                .then((data) => {
                    this.teachers = data;
                })
                .catch(function (error) {
                    console.log(error);
                });
        },

        // ---------- fetch: GET the lessons of the chosen teacher ----------
        loadTeacherLessons() {
            this.searchText = "";

            // "All teachers" chosen -> show every lesson again
            if (this.selectedTeacher === "") {
                this.getLessons();
                return;
            }

            fetch(API_URL + "/teachers/" + this.selectedTeacher + "/lessons")
                .then(function (response) {
                    return response.json();
                })
                .then((data) => {
                    this.lessons = data;
                })
                .catch(function (error) {
                    console.log(error);
                });
        },

        // Returns "First Last" of the teacher who teaches this lesson
        teacherName(lesson) {
            for (let i = 0; i < this.teachers.length; i++) {
                let teacher = this.teachers[i];
                if (teacher.lessons.includes(lesson._id)) {
                    return teacher.firstName + " " + teacher.lastName;
                }
            }
            return "";
        },

        // Image comes from the server's static file middleware
        imageUrl(lesson) {
            return API_URL + "/images/" + lesson.image;
        },

        // How many of this lesson are already in the cart
        cartCount(lesson) {
            let count = 0;
            for (let i = 0; i < this.cart.length; i++) {
                if (this.cart[i]._id === lesson._id) {
                    count++;
                }
            }
            return count;
        },

        // Spaces left = spaces in the database - spaces already in the cart
        spacesLeft(lesson) {
            return lesson.space - this.cartCount(lesson);
        },

        // Add ONE space of this lesson to the cart
        addToCart(lesson) {
            if (this.spacesLeft(lesson) > 0) {
                this.cart.push(lesson);
                this.orderMessage = "";
            }
        },

        // Remove one item from the cart; its space goes back to the lesson list
        removeFromCart(index) {
            this.cart.splice(index, 1);
        },

        // Switch between the lessons page and the cart page
        toggleCart() {
            this.showLessons = !this.showLessons;
        },

        // ---------- fetch: POST the order, then PUT the new spaces ----------
        checkout() {
            // 1. group the cart: one entry per lesson with how many spaces
            let items = [];
            for (let i = 0; i < this.cart.length; i++) {
                let lesson = this.cart[i];
                let found = items.find(function (item) {
                    return item.lessonId === lesson._id;
                });
                if (found) {
                    found.spaces++;
                } else {
                    items.push({ lessonId: lesson._id, topic: lesson.topic, spaces: 1, lesson: lesson });
                }
            }

            // 2. the order we send to the server
            let newOrder = {
                name: this.order.name,
                phone: this.order.phone,
                lessonIDs: items.map(function (item) { return item.lessonId; }),
                spaces: this.cart.length,
                lessons: items.map(function (item) {
                    return { lessonId: item.lessonId, topic: item.topic, spaces: item.spaces };
                })
            };

            // 3. POST the order
            fetch(API_URL + "/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newOrder)
            })
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error("Order was not saved");
                    }
                    return response.json();
                })
                .then(() => {
                    // 4. PUT the new number of spaces for every lesson in the order
                    let updates = items.map(function (item) {
                        return fetch(API_URL + "/lessons/" + item.lessonId, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ space: item.lesson.space - item.spaces })
                        });
                    });
                    return Promise.all(updates); // wait for all the PUTs
                })
                .then(() => {
                    // 5. show the confirmation and reset everything
                    this.orderMessage = "Thank you " + this.order.name +
                        ", your order for " + newOrder.spaces + " space(s) has been submitted!";
                    this.cart = [];
                    this.order = { name: "", phone: "" };
                    this.searchText = "";
                    this.selectedTeacher = "";
                    this.getLessons(); // reload lessons with the new spaces
                })
                .catch((error) => {
                    console.log(error);
                    this.orderMessage = "Sorry, the order could not be submitted.";
                });
        }
    }
});

app.mount("#app");
