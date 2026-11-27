import mongoose, { Schema } from "mongoose";
import { ITournament } from "@tc/types/Tournament";
import startCase from "lodash/startCase.js";
import utils from "@tc/utils/server";
import { softDeletePlugin } from "../plugins/softDeletePlugin";

const TournamentSchema = new Schema<ITournament>(
    {
        name: { type: String, required: true },
        modes: [{ type: String, required: true }],
        startDate: {
            type: Date,
            required: true,
            set: utils.setDateToNoon,
            get: (date: Date) => date,
        },
        endDate: {
            type: Date,
            required: true,
            set: utils.setDateToNoon,
            get: (date: Date) => date,
        },
        forumUrl: { type: String },
        bannerUrl: { type: String },
        threadId: { type: String },
        hosts: {
            type: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
            validate: {
                validator(hosts: any[]) {
                    return hosts && hosts.length > 0;
                },
                message: "At least one host is required",
            },
        },
        type: { type: String, required: true },
        status: { type: String, required: true },
        isActive: { type: Boolean, default: true },
        badges: [{ type: Schema.Types.ObjectId, ref: "Attachment" }],
        assignedReviewers: [{ type: Schema.Types.ObjectId, ref: "User" }],
        mainReviewer: { type: Schema.Types.ObjectId, ref: "User" },
        reviews: [{ type: Schema.Types.ObjectId, ref: "Review" }],
        logs: [
            {
                user: { type: Schema.Types.ObjectId, ref: "User" },
                action: { type: String, required: true },
                icon: { type: String, default: "history" },
                createdAt: { type: Date, default: Date.now },
            },
        ],
        notes: [{ type: Schema.Types.ObjectId, ref: "Message" }],
        winners: [{ type: Schema.Types.ObjectId, ref: "User" }],
        enchantUrl: { type: String, sparse: true, index: true },
        startedReviewAt: { type: Date },
        tags: [{ type: String }],
        reviewHistory: [
            {
                user: { type: Schema.Types.ObjectId, ref: "User", required: true },
                action: { type: String, required: true, enum: ["assign", "remove", "initial"] },
                createdAt: { type: Date, required: true },
                updatedAt: { type: Date, required: true },
            },
        ],
        extraLinks: [
            {
                type: {
                    type: String,
                    enum: [
                        "news",
                        "wiki",
                        "challonge",
                        "sheet",
                        "website",
                        "mappersguild",
                        "contest",
                        "discord",
                        "twitch",
                        "youtube",
                    ],
                    required: true,
                },
                name: { type: String, required: true },
                url: { type: String, required: true },
            },
        ],
    },
    {
        timestamps: true,
        toJSON: { virtuals: true, getters: true },
        toObject: { virtuals: true, getters: true },
    },
);

TournamentSchema.virtual("isTournament").get(function (this: ITournament) {
    return this.type === "tournament";
});

TournamentSchema.virtual("isContest").get(function (this: ITournament) {
    return this.type === "contest";
});

TournamentSchema.virtual("statusString").get(function (this: ITournament) {
    return startCase(this.status);
});

TournamentSchema.plugin(softDeletePlugin);

const Tournament = mongoose.model<ITournament>("Tournament", TournamentSchema);

export default Tournament;
