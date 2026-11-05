
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Resend } = require("resend");

require("dotenv").config();

const User = require("./models/User");
const Workload = require("./models/Workload");
const Consultation = require("./models/Consultation");

const {
    authenticateToken,
    requireOwner
} = require("./middleware/auth");

const app = express();

// =====================================================
// CORS CONFIGURATION
// =====================================================

const allowedOrigins = [
    "http://localhost:5500",
    "http://localhost:5501",
    "http://127.0.0.1:5500",
    "http://127.0.0.1:5501",

    "https://curious-kitten-8b981e.netlify.app",
    "https://kaleidoscopic-brioche-25e14d.netlify.app",
    "https://ca-anil-raghuvanshi-website.netlify.app",
    "https://clever-pithivier-dcc022.netlify.app",
    "https://comfy-praline-9d3616.netlify.app"
];

app.use(cors({
    origin: function (origin, callback) {

        // Allow requests without an Origin header
        // (for example, server-to-server requests).
        if (!origin) {
            return callback(null, true);
        }

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        console.error("CORS BLOCKED ORIGIN:", origin);

        return callback(
            new Error("Origin not allowed by CORS")
        );
    },

    credentials: true,

    methods: [
        "GET",
        "POST",
        "PUT",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ]
}));

// Handle JSON and form data
app.use(express.json({ limit: "10mb" }));

app.use(express.urlencoded({
    extended: true
}));

// =====================================================
// RESEND EMAIL CONFIGURATION
// =====================================================

let resend = null;

if (process.env.RESEND_API_KEY) {

    resend = new Resend(
        process.env.RESEND_API_KEY
    );

    console.log("Resend API configured successfully");

} else {

    console.error("RESEND_API_KEY is missing");

}

// =====================================================
// HOME ROUTE
// =====================================================

app.get("/", (req, res) => {

    res.status(200).json({
        success: true,
        message: "CA Anil Raghuvanshi Backend is Running!"
    });

});

// =====================================================
// HEALTH CHECK
// =====================================================

app.get("/api/health", (req, res) => {

    res.status(200).json({
        success: true,
        server: "running",
        database:
            mongoose.connection.readyState === 1
                ? "connected"
                : "disconnected"
    });

});

// =====================================================
// LOGIN
// =====================================================

app.post("/api/auth/login", async (req, res) => {

    try {

        const { username, password } = req.body;

        if (!username || !password) {

            return res.status(400).json({
                message: "Username and password are required"
            });

        }

        const cleanUsername = username.trim().toLowerCase();

        const user = await User.findOne({
            username: cleanUsername
        });

        if (!user) {

            return res.status(401).json({
                message: "Invalid username or password"
            });

        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {

            return res.status(401).json({
                message: "Invalid username or password"
            });

        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing");
        }

        const token = jwt.sign(
            {
                id: user._id.toString(),
                username: user.username,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "8h"
            }
        );

        return res.status(200).json({

            token,

            user: {
                _id: user._id,
                name: user.name,
                username: user.username,
                role: user.role
            }

        });

    } catch (error) {

        console.error("LOGIN ERROR:", error);

        return res.status(500).json({
            message: "Server error during login"
        });

    }

});

// =====================================================
// AUTHENTICATED USER
// =====================================================

app.get(
    "/api/auth/me",
    authenticateToken,
    async (req, res) => {

        try {

            const user = await User.findById(
                req.user.id
            ).select("-password");

            if (!user) {

                return res.status(404).json({
                    message: "User not found"
                });

            }

            return res.json(user);

        } catch (error) {

            console.error("AUTH ME ERROR:", error);

            return res.status(500).json({
                message: "Server error"
            });

        }

    }
);

// =====================================================
// GET EMPLOYEES
// =====================================================

app.get(
    "/api/employees",
    authenticateToken,
    async (req, res) => {

        try {

            const employees = await User.find({
                role: "employee"
            })
                .select("-password")
                .sort({ createdAt: -1 });

            return res.json(employees);

        } catch (error) {

            console.error("GET EMPLOYEES ERROR:", error);

            return res.status(500).json({
                message: "Failed to fetch employees"
            });

        }

    }
);

// =====================================================
// CREATE EMPLOYEE
// =====================================================

app.post(
    "/api/employees",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const { name, username, password } = req.body;

            if (!name || !username || !password) {

                return res.status(400).json({
                    message: "Name, username and password are required"
                });

            }

            const cleanUsername = username.trim().toLowerCase();

            const existingUser = await User.findOne({
                username: cleanUsername
            });

            if (existingUser) {

                return res.status(409).json({
                    message: "Username already exists"
                });

            }

            const hashedPassword = await bcrypt.hash(
                password,
                10
            );

            const employee = await User.create({

                name: name.trim(),
                username: cleanUsername,
                password: hashedPassword,
                role: "employee"

            });

            return res.status(201).json({

                message: "Employee created successfully",

                employee: {
                    _id: employee._id,
                    name: employee.name,
                    username: employee.username,
                    role: employee.role
                }

            });

        } catch (error) {

            console.error("CREATE EMPLOYEE ERROR:", error);

            return res.status(500).json({
                message: "Failed to create employee"
            });

        }

    }
);

// =====================================================
// GET WORKLOADS
// =====================================================

app.get(
    "/api/workload",
    authenticateToken,
    async (req, res) => {

        try {

            const workloads = await Workload.find()
                .sort({ createdAt: -1 });

            return res.json(workloads);

        } catch (error) {

            console.error("GET WORKLOAD ERROR:", error);

            return res.status(500).json({
                message: "Failed to fetch workload"
            });

        }

    }
);

// =====================================================
// CREATE WORKLOAD
// =====================================================

app.post(
    "/api/workload",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const {
                employeeId,
                task,
                priority,
                deadline,
                status
            } = req.body;

            if (!employeeId || !task || !priority || !deadline) {

                return res.status(400).json({
                    message: "Employee, task, priority and deadline are required"
                });

            }

            if (!mongoose.Types.ObjectId.isValid(employeeId)) {

                return res.status(400).json({
                    message: "Invalid employee ID"
                });

            }

            const employee = await User.findOne({
                _id: employeeId,
                role: "employee"
            });

            if (!employee) {

                return res.status(404).json({
                    message: "Employee not found"
                });

            }

            const workload = await Workload.create({

                employeeId: employeeId,
                employeeName: employee.name,
                task: task.trim(),
                priority: priority,
                deadline: deadline,
                status: status || "Pending"

            });

            return res.status(201).json({

                message: "Work assigned successfully",
                workload

            });

        } catch (error) {

            console.error("CREATE WORKLOAD ERROR:", error);

            return res.status(500).json({
                message: "Failed to assign work",
                error: error.message
            });

        }

    }
);

// =====================================================
// UPDATE WORKLOAD
// =====================================================

app.put(
    "/api/workload/:id",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const workloadId = req.params.id;

            if (!mongoose.Types.ObjectId.isValid(workloadId)) {

                return res.status(400).json({
                    success: false,
                    message: "Invalid workload ID."
                });

            }

            const {
                employeeId,
                task,
                priority,
                deadline,
                status
            } = req.body;

            if (!task || !task.trim()) {

                return res.status(400).json({
                    success: false,
                    message: "Task is required."
                });

            }

            if (!employeeId) {

                return res.status(400).json({
                    success: false,
                    message: "Employee is required."
                });

            }

            if (!mongoose.Types.ObjectId.isValid(employeeId)) {

                return res.status(400).json({
                    success: false,
                    message: "Invalid employee ID."
                });

            }

            const employee = await User.findOne({
                _id: employeeId,
                role: "employee"
            });

            if (!employee) {

                return res.status(404).json({
                    success: false,
                    message: "Employee not found."
                });

            }

            const updatedWorkload =
                await Workload.findByIdAndUpdate(
                    workloadId,
                    {
                        employeeId: employee._id,
                        employeeName: employee.name,
                        task: task.trim(),
                        priority: priority || "Medium",
                        deadline: deadline || "",
                        status: status || "Pending"
                    },
                    {
                        new: true,
                        runValidators: true
                    }
                );

            if (!updatedWorkload) {

                return res.status(404).json({
                    success: false,
                    message: "Workload not found."
                });

            }

            console.log("WORKLOAD UPDATED SUCCESSFULLY");

            return res.json({

                success: true,
                message: "Workload updated successfully.",
                workload: updatedWorkload

            });

        } catch (error) {

            console.error("UPDATE WORKLOAD ERROR:", error);

            return res.status(500).json({

                success: false,
                message: "Failed to update workload.",
                error: error.message

            });

        }

    }
);

// =====================================================
// DELETE WORKLOAD
// =====================================================

app.delete(
    "/api/workload/:id",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const workloadId = req.params.id;

            if (!mongoose.Types.ObjectId.isValid(workloadId)) {

                return res.status(400).json({
                    message: "Invalid workload ID."
                });

            }

            const deletedWorkload =
                await Workload.findByIdAndDelete(workloadId);

            if (!deletedWorkload) {

                return res.status(404).json({
                    message: "Workload not found."
                });

            }

            return res.json({
                message: "Workload deleted successfully."
            });

        } catch (error) {

            console.error("DELETE WORKLOAD ERROR:", error);

            return res.status(500).json({
                message: "Failed to delete workload."
            });

        }

    }
);

// =====================================================
// CREATE CONSULTATION + SEND EMAIL
// =====================================================

app.post("/api/consultations", async (req, res) => {

    try {

        console.log("CONSULTATION REQUEST RECEIVED");

        const {
            name,
            email,
            phone,
            service,
            message
        } = req.body;

        if (!name || !email || !phone || !service) {

            return res.status(400).json({

                success: false,
                message: "Name, email, phone and service are required"

            });

        }

        const consultation = await Consultation.create({

            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            service: service.trim(),
            message: message ? message.trim() : ""

        });

        console.log(
            "CONSULTATION SAVED:",
            consultation._id.toString()
        );

        if (!resend) {

            console.error("RESEND_API_KEY IS MISSING");

            return res.status(500).json({

                success: false,
                message: "Consultation saved, but Resend is not configured"

            });

        }

        if (!process.env.EMAIL_FROM || !process.env.EMAIL_TO) {

            console.error("EMAIL_FROM OR EMAIL_TO IS MISSING");

            return res.status(500).json({

                success: false,
                message: "Consultation saved, but email configuration is missing"

            });

        }

        const escapeHtml = (value = "") => String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        const result = await resend.emails.send({

            from: process.env.EMAIL_FROM,
            to: [process.env.EMAIL_TO],
            replyTo: email.trim(),

            subject: "New Consultation Request - CA Anil Raghuvanshi",

            html: `
                <div style="
                    font-family: Arial, sans-serif;
                    line-height: 1.6;
                    max-width: 600px;
                    margin: auto;
                    padding: 20px;
                    border: 1px solid #ddd;
                    border-radius: 10px;
                ">
                    <h2 style="color: #0b315d;">
                        New Consultation Request
                    </h2>

                    <p>
                        A new consultation request has been received
                        from the CA Anil Raghuvanshi website.
                    </p>

                    <hr>

                    <p><strong>Name:</strong> ${escapeHtml(name.trim())}</p>
                    <p><strong>Email:</strong> ${escapeHtml(email.trim())}</p>
                    <p><strong>Phone:</strong> ${escapeHtml(phone.trim())}</p>
                    <p><strong>Service:</strong> ${escapeHtml(service.trim())}</p>
                    <p><strong>Message:</strong> ${
                        escapeHtml(message ? message.trim() : "No message provided")
                    }</p>

                    <hr>

                    <p>
                        This email was generated from the
                        CA Anil Raghuvanshi website.
                    </p>
                </div>
            `

        });

        console.log("RESEND RESPONSE:", result);

        if (result.error) {

            console.error("RESEND EMAIL FAILED:", result.error);

            return res.status(500).json({

                success: false,
                message: "Consultation saved, but email could not be sent",
                emailError: result.error

            });

        }

        console.log(
            "CONSULTATION EMAIL SENT:",
            result.data?.id
        );

        return res.status(201).json({

            success: true,
            message: "Consultation submitted and email sent successfully",
            consultation,
            emailId: result.data?.id

        });

    } catch (error) {

        console.error("CONSULTATION / EMAIL ERROR:", error);

        return res.status(500).json({

            success: false,
            message: "Consultation saved, but email sending failed",
            error: error.message

        });

    }

});

// =====================================================
// GET CONSULTATIONS
// =====================================================

app.get(
    "/api/consultations",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const consultations = await Consultation.find()
                .sort({ createdAt: -1 });

            return res.json(consultations);

        } catch (error) {

            console.error("GET CONSULTATIONS ERROR:", error);

            return res.status(500).json({
                message: "Failed to fetch consultations"
            });

        }

    }
);

// =====================================================
// UPDATE CONSULTATION
// =====================================================

app.put(
    "/api/consultations/:id",
    authenticateToken,
    requireOwner,
    async (req, res) => {

        try {

            const { status } = req.body;

            const consultation =
                await Consultation.findByIdAndUpdate(
                    req.params.id,
                    { status },
                    {
                        new: true,
                        runValidators: true
                    }
                );

            if (!consultation) {

                return res.status(404).json({
                    message: "Consultation not found"
                });

            }

            return res.json({

                message: "Consultation updated successfully",
                consultation

            });

        } catch (error) {

            console.error("UPDATE CONSULTATION ERROR:", error);

            return res.status(500).json({
                message: "Failed to update consultation"
            });

        }

    }
);

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use((error, req, res, next) => {

    console.error("SERVER ERROR:", error.message);

    if (error.message === "Origin not allowed by CORS") {

        return res.status(403).json({
            success: false,
            message: "CORS origin not allowed"
        });

    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });

});

// =====================================================
// START SERVER
// =====================================================

const PORT = process.env.PORT || 5000;

async function startServer() {

    try {

        console.log("=================================");
        console.log("Connecting to MongoDB...");
        console.log("=================================");

        if (!process.env.MONGO_URI) {

            console.error("MONGO_URI is missing");
            process.exit(1);

        }

        if (!process.env.JWT_SECRET) {

            console.error("JWT_SECRET is missing");
            process.exit(1);

        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB Connected Successfully");

        app.listen(
            PORT,
            "0.0.0.0",
            () => {

                console.log("=================================");
                console.log(`Server running on port ${PORT}`);
                console.log("=================================");

            }
        );

    } catch (error) {

        console.error("MONGODB CONNECTION FAILED");
        console.error("ERROR NAME:", error.name);
        console.error("ERROR MESSAGE:", error.message);

        process.exit(1);

    }

}

startServer();
