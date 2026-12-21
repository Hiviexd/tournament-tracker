import mongoose, { Schema } from "mongoose";
import { IMessage } from "@tc/types/Message";
import { softDeletePlugin } from "../plugins/softDeletePlugin";

const MessageSchema = new Schema<IMessage>(
    {
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        content: { type: String, required: true },
        isCommittee: { type: Boolean, required: true, default: false },
        isNote: { type: Boolean, default: false },
        attachments: [{ type: Schema.Types.ObjectId, ref: "Attachment" }],
        event: { type: String, enum: ["close", "reopen"] },
    },
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

MessageSchema.plugin(softDeletePlugin);

const Message = mongoose.model<IMessage>("Message", MessageSchema);

export default Message;
